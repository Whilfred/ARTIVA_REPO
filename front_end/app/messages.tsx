// ARTIVA/front_end/app/messages.tsx
import React, { useState, useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  SafeAreaView,
} from "react-native";
import { useRouter, Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import Colors from "../constants/Colors";
import { API_BASE_URL } from "../constants/Api";

interface Message {
  id: number;
  user_id: number;
  sender_type: "client" | "admin";
  content: string;
  is_read: boolean;
  created_at: string;
}

export default function MessagesScreen() {
  const router = useRouter();
  const { user, userToken, effectiveAppColorScheme } = useAuth();

  const currentScheme = effectiveAppColorScheme ?? "light";
  const pageBackgroundColor = Colors[currentScheme].background;
  const textColor = Colors[currentScheme].text;
  const cardBorderColor = Colors[currentScheme].cardBorder;

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const flatListRef = useRef<FlatList>(null);

  // =============================================================================
  // Charger les messages
  // =============================================================================
  const fetchMessages = async () => {
    if (!user || !userToken) return;

    try {
      const res = await fetch(`${API_BASE_URL}/messages/${user.id}`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || "Erreur chargement messages");
      }

      const data = await res.json();
      setMessages(data.messages || []);
      setError("");
    } catch (err: any) {
      console.error("Erreur fetchMessages:", err);
      setError(err.message || "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  };

  // =============================================================================
  // Envoyer un message
  // =============================================================================
  const handleSend = async () => {
    if (!inputText.trim() || !user || !userToken || sending) return;

    const content = inputText.trim();
    setInputText("");
    setSending(true);

    try {
      const res = await fetch(`${API_BASE_URL}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ content }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || "Erreur envoi message");
      }

      const data = await res.json();
      // Ajouter le message localement
      setMessages((prev) => [...prev, data.message]);
    } catch (err: any) {
      console.error("Erreur envoi message:", err);
      setError(err.message || "Erreur d'envoi");
      // Remettre le texte dans le champ
      setInputText(content);
    } finally {
      setSending(false);
    }
  };

  // =============================================================================
  // Marquer les messages admin comme lus
  // =============================================================================
  const markAdminMessagesAsRead = async () => {
    if (!userToken) return;

    const unreadAdminMessages = messages.filter(
      (m) => m.sender_type === "admin" && !m.is_read
    );

    for (const msg of unreadAdminMessages) {
      try {
        await fetch(`${API_BASE_URL}/messages/${msg.id}/read`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${userToken}` },
        });
      } catch (err) {
        // Silencieux
      }
    }
  };

  // =============================================================================
  // Polling : rafraîchir toutes les 10 secondes
  // =============================================================================
  useEffect(() => {
    fetchMessages();

    const interval = setInterval(fetchMessages, 10000);
    return () => clearInterval(interval);
  }, [user, userToken]);

  // Marquer comme lus quand on ouvre l'écran
  useEffect(() => {
    if (messages.length > 0) {
      markAdminMessagesAsRead();
    }
  }, [messages.length]);

  // Auto-scroll en bas à chaque nouveau message
  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);

  // =============================================================================
  // Rendu d'un message
  // =============================================================================
  const renderMessage = ({ item }: { item: Message }) => {
    const isClient = item.sender_type === "client";
    const date = new Date(item.created_at);
    const time = date.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });

    return (
      <View
        style={[
          styles.messageRow,
          isClient ? styles.messageRowClient : styles.messageRowAdmin,
        ]}
      >
        {!isClient && (
          <View style={styles.avatarAdmin}>
            <Text style={styles.avatarText}>A</Text>
          </View>
        )}
        <View
          style={[
            styles.messageBubble,
            isClient ? styles.messageBubbleClient : styles.messageBubbleAdmin,
          ]}
        >
          <Text
            style={[
              styles.messageText,
              isClient ? styles.messageTextClient : styles.messageTextAdmin,
            ]}
          >
            {item.content}
          </Text>
          <Text
            style={[
              styles.messageTime,
              isClient ? styles.messageTimeClient : styles.messageTimeAdmin,
            ]}
          >
            {time}
          </Text>
        </View>
      </View>
    );
  };

  // =============================================================================
  // RENDU
  // =============================================================================
  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: pageBackgroundColor }]}
    >
      <Stack.Screen
        options={{
          title: "Assistant Artiva",
          headerStyle: { backgroundColor: pageBackgroundColor },
          headerTintColor: textColor,
          headerTitleStyle: { fontWeight: "700" },
        }}
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color="#FF6A00" />
            <Text style={[styles.loadingText, { color: textColor }]}>
              Chargement de la conversation...
            </Text>
          </View>
        ) : (
          <>
            {messages.length === 0 && (
              <View style={styles.emptyContainer}>
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={60}
                  color="#ccc"
                />
                <Text style={[styles.emptyTitle, { color: textColor }]}>
                  Comment pouvons-nous vous aider ?
                </Text>
                <Text style={[styles.emptySubtitle, { color: textColor, opacity: 0.6 }]}>
                  Envoyez votre premier message à l'assistant Artiva.
                </Text>
              </View>
            )}

            <FlatList
              ref={flatListRef}
              data={messages}
              keyExtractor={(item) => item.id.toString()}
              renderItem={renderMessage}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={null}
            />

            {error ? (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* Zone de saisie */}
            <View
              style={[
                styles.inputContainer,
                { borderTopColor: cardBorderColor },
              ]}
            >
              <TextInput
                style={[styles.input, { color: textColor, borderColor: cardBorderColor }]}
                placeholder="Votre message..."
                placeholderTextColor="#999"
                value={inputText}
                onChangeText={setInputText}
                multiline
                maxLength={1000}
              />
              <TouchableOpacity
                style={[
                  styles.sendButton,
                  (!inputText.trim() || sending) && styles.sendButtonDisabled,
                ]}
                onPress={handleSend}
                disabled={!inputText.trim() || sending}
              >
                {sending ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="send" size={20} color="#fff" />
                )}
              </TouchableOpacity>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginTop: 16,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 14,
    marginTop: 8,
    textAlign: "center",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexGrow: 1,
  },
  messageRow: {
    flexDirection: "row",
    marginBottom: 12,
    alignItems: "flex-end",
  },
  messageRowClient: {
    justifyContent: "flex-end",
  },
  messageRowAdmin: {
    justifyContent: "flex-start",
  },
  avatarAdmin: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#FF6A00",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  avatarText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
  messageBubble: {
    maxWidth: "75%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  messageBubbleClient: {
    backgroundColor: "#FF6A00",
    borderBottomRightRadius: 4,
  },
  messageBubbleAdmin: {
    backgroundColor: "#f0f0f0",
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  messageTextClient: {
    color: "#fff",
  },
  messageTextAdmin: {
    color: "#333",
  },
  messageTime: {
    fontSize: 10,
    marginTop: 4,
    alignSelf: "flex-end",
  },
  messageTimeClient: {
    color: "rgba(255,255,255,0.7)",
  },
  messageTimeAdmin: {
    color: "#888",
  },
  errorContainer: {
    backgroundColor: "#fee",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  errorText: {
    color: "#c00",
    fontSize: 13,
    textAlign: "center",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    backgroundColor: "rgba(0,0,0,0.02)",
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 100,
    marginRight: 8,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FF6A00",
    justifyContent: "center",
    alignItems: "center",
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
});
