// admin_panel/src/pages/ProductAddPage.js
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { API_BASE_URL } from '../config';

function ProductAddPage() {
  const navigate = useNavigate();
  const [productName, setProductName] = useState('');
  const [description, setDescription] = useState(''); // Contiendra du HTML
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [categories, setCategories] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [selectedTags, setSelectedTags] = useState([]);
  const [sku, setSku] = useState('');
  const [isPublished, setIsPublished] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const categoriesResponse = await axios.get(`${API_BASE_URL}/categories`);
        setCategories(categoriesResponse.data || []);
        setTags([
          { id: 1, name: 'nouveau' },
          { id: 2, name: 'pour_vous' },
          { id: 3, name: 'populaire' },
        ]);
      } catch (err) {
        console.error("Erreur de chargement catégories/tags:", err);
        setError('Impossible de charger les catégories ou les tags.');
      }
    };
    fetchData();
  }, []);

  const handleCategoryChange = (categoryId) => {
    setSelectedCategories(prev =>
      prev.includes(categoryId) ? prev.filter(id => id !== categoryId) : [...prev, categoryId]
    );
  };

  const handleTagChange = (tagId) => {
    setSelectedTags(prev =>
      prev.includes(tagId) ? prev.filter(id => id !== tagId) : [...prev, tagId]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setIsLoading(true);

    const adminToken = localStorage.getItem('adminToken');
    if (!adminToken) {
      setError('Non authentifié. Veuillez vous reconnecter.');
      setIsLoading(false);
      navigate('/login');
      return;
    }

    const productData = {
      name: productName,
      description, // HTML enrichi
      price: parseFloat(price),
      stock: parseInt(stock, 10),
      image_url: imageUrl,
      category_ids: selectedCategories.map(id => parseInt(id, 10)),
      tag_ids: selectedTags.map(id => parseInt(id, 10)),
      sku: sku || null,
      is_published: isPublished,
    };

    try {
      await axios.post(`${API_BASE_URL}/products`, productData, {
        headers: {
          'Authorization': `Bearer ${adminToken}`,
          'Content-Type': 'application/json',
        },
      });
      setSuccess('Produit ajouté avec succès !');
      setProductName(''); setDescription(''); setPrice(''); setStock(''); setImageUrl('');
      setSelectedCategories([]); setSelectedTags([]); setSku(''); setIsPublished(false);
    } catch (err) {
      console.error("Erreur d'ajout produit:", err);
      setError(err.response?.data?.message || 'Erreur lors de l\'ajout du produit.');
    } finally {
      setIsLoading(false);
    }
  };

  // Configuration de la barre d'outils Quill
  const quillModules = {
    toolbar: [
      [{ header: [1, 2, 3, false] }],              // Titres
      [{ size: ['small', false, 'large', 'huge'] }], // Tailles
      ['bold', 'italic', 'underline', 'strike'],    // Styles
      [{ color: [] }, { background: [] }],          // Couleur texte / surlignage
      [{ align: [] }],                              // Alignement (gauche, centre, droite, justify)
      [{ list: 'ordered' }, { list: 'bullet' }],    // Listes
      ['blockquote', 'code-block'],
      ['link', 'image'],
      ['clean'],                                    // Effacer formatage
    ],
  };

  const quillFormats = [
    'header', 'size',
    'bold', 'italic', 'underline', 'strike',
    'color', 'background',
    'align',
    'list', 'bullet',
    'blockquote', 'code-block',
    'link', 'image',
  ];

  return (
    <div style={{ padding: '20px', fontFamily: 'sans-serif' }}>
      <Link to="/dashboard" style={{ marginBottom: '20px', display: 'inline-block' }}>← Retour au Tableau de Bord</Link>
      <h1>Ajouter un Nouveau Produit</h1>
      <form onSubmit={handleSubmit}>
        {/* Nom */}
        <div style={{ marginBottom: '15px' }}>
          <label htmlFor="productName">Nom du produit :</label>
          <input type="text" id="productName" value={productName} onChange={(e) => setProductName(e.target.value)} required style={formStyles.input} />
        </div>

        {/* Description enrichie */}
        <div style={{ marginBottom: '15px' }}>
          <label>Description :</label>
          <div style={{ marginTop: '5px', backgroundColor: 'white' }}>
            <ReactQuill
              theme="snow"
              value={description}
              onChange={setDescription}
              modules={quillModules}
              formats={quillFormats}
              placeholder="Décrivez le produit (gras, couleurs, taille, centrage...)"
              style={{ minHeight: '200px' }}
            />
          </div>
          <small style={{ color: '#666' }}>
            Utilisez la barre d'outils pour mettre en forme : taille, couleur, centrage, gras, listes, liens, etc.
          </small>
        </div>

        {/* Prix */}
        <div style={{ marginBottom: '15px' }}>
          <label htmlFor="price">Prix :</label>
          <input type="number" id="price" value={price} onChange={(e) => setPrice(e.target.value)} required step="0.01" style={formStyles.input} />
        </div>

        {/* Stock */}
        <div style={{ marginBottom: '15px' }}>
          <label htmlFor="stock">Stock :</label>
          <input type="number" id="stock" value={stock} onChange={(e) => setStock(e.target.value)} required step="1" style={formStyles.input} />
        </div>

        {/* SKU */}
        <div style={{ marginBottom: '15px' }}>
          <label htmlFor="sku">SKU (Optionnel) :</label>
          <input type="text" id="sku" value={sku} onChange={(e) => setSku(e.target.value)} style={formStyles.input} />
        </div>

        {/* Image */}
        <div style={{ marginBottom: '15px' }}>
          <label htmlFor="imageUrl">URL de l'image principale :</label>
          <input type="text" id="imageUrl" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} style={formStyles.input} />
        </div>

        {/* Catégories */}
        <div style={{ marginBottom: '15px' }}>
          <p>Catégories :</p>
          {categories.length > 0 ? categories.map(cat => (
            <div key={cat.id} style={{ display: 'flex', alignItems: 'center', marginBottom: '5px' }}>
              <input type="checkbox" id={`cat-${cat.id}`} value={cat.id} checked={selectedCategories.includes(cat.id)} onChange={() => handleCategoryChange(cat.id)} style={{ marginRight: '8px' }} />
              <label htmlFor={`cat-${cat.id}`}>{cat.name}</label>
            </div>
          )) : <p>Chargement des catégories...</p>}
        </div>

        {/* Tags */}
        <div style={{ marginBottom: '15px' }}>
          <p>Tags (Optionnel: Nouveau, Pour vous, etc.) :</p>
          {tags.map(tag => (
            <div key={tag.id} style={{ display: 'flex', alignItems: 'center', marginBottom: '5px' }}>
              <input type="checkbox" id={`tag-${tag.id}`} value={tag.id} checked={selectedTags.includes(tag.id)} onChange={() => handleTagChange(tag.id)} style={{ marginRight: '8px' }} />
              <label htmlFor={`tag-${tag.id}`}>{tag.name}</label>
            </div>
          ))}
        </div>

        {/* Publié ? */}
        <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center' }}>
          <input type="checkbox" id="isPublished" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} style={{ marginRight: '8px' }} />
          <label htmlFor="isPublished">Publier ce produit ?</label>
        </div>

        {error && <p style={{ color: 'red' }}>{error}</p>}
        {success && <p style={{ color: 'green' }}>{success}</p>}

        <button type="submit" disabled={isLoading} style={formStyles.button}>
          {isLoading ? 'Ajout en cours...' : 'Ajouter le Produit'}
        </button>
      </form>
    </div>
  );
}

const formStyles = {
  input: {
    width: 'calc(100% - 16px)',
    padding: '10px',
    marginTop: '5px',
    border: '1px solid #ccc',
    borderRadius: '5px',
    fontSize: '16px',
  },
  button: {
    padding: '12px 20px',
    backgroundColor: 'green',
    color: 'white',
    border: 'none',
    borderRadius: '5px',
    cursor: 'pointer',
    fontSize: '16px',
    opacity: 1,
  },
};

export default ProductAddPage;
