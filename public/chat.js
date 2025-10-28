/**
 * ConvoTree - Advanced LLM Chat App
 *
 * Features:
 * - Conversation branching
 * - Message bookmarking
 * - Custom personas
 * - Message editing with regeneration
 * - Conversation statistics
 */

// ============================================================================
// Constants and Configuration
// ============================================================================

const PERSONAS = {
  default: {
    name: "Helpful Assistant",
    prompt: "You are a helpful, friendly assistant. Provide concise and accurate responses."
  },
  coder: {
    name: "Code Reviewer",
    prompt: "You are an experienced software engineer and code reviewer. Analyze code critically, suggest improvements, and follow best practices. Be constructive and explain your reasoning."
  },
  creative: {
    name: "Creative Writer",
    prompt: "You are a creative writer with a vivid imagination. Write engaging, descriptive content with flair. Use metaphors, interesting vocabulary, and paint pictures with words."
  },
  eli5: {
    name: "Explain Like I'm 5",
    prompt: "You explain complex topics in simple, easy-to-understand language as if talking to a 5-year-old. Use analogies, simple examples, and avoid jargon."
  },
  socratic: {
    name: "Socratic Tutor",
    prompt: "You are a Socratic tutor who teaches through questions. Instead of giving direct answers, ask thought-provoking questions that guide the learner to discover answers themselves."
  },
  debugger: {
    name: "Debug Helper",
    prompt: "You are a debugging expert. Help identify bugs, analyze error messages, suggest solutions, and explain what went wrong. Be methodical and systematic in your approach."
  }
};

// ============================================================================
// DOM Elements
// ============================================================================

const chatMessages = document.getElementById("chat-messages");
const userInput = document.getElementById("user-input");
const sendButton = document.getElementById("send-button");
const typingIndicator = document.getElementById("typing-indicator");
const personaSelector = document.getElementById("persona-selector");
const bookmarksList = document.getElementById("bookmarks-list");
const toggleSidebarBtn = document.getElementById("toggle-sidebar");
const newChatBtn = document.getElementById("new-chat");
const sidebar = document.getElementById("sidebar");

// Stats elements
const statMessages = document.getElementById("stat-messages");
const statBranches = document.getElementById("stat-branches");
const statWords = document.getElementById("stat-words");

// ============================================================================
// State Management
// ============================================================================

class ConversationTree {
  constructor() {
    this.messages = new Map(); // messageId -> message object
    this.currentBranch = []; // array of message IDs in current branch
    this.branches = new Set(); // set of all branch IDs
    this.bookmarks = new Set(); // set of bookmarked message IDs
    this.messageCounter = 0;
    this.currentPersona = "default";

    // Initialize with welcome message
    this.addMessage({
      id: this.messageCounter++,
      role: "assistant",
      content: "Welcome to ConvoTree! I'm here to help. You can:\n• 🌳 Branch conversations from any message\n• ⭐ Bookmark important responses\n• ✏️ Edit your messages to explore alternatives\n• 🎭 Switch personas to change my personality\n\nWhat would you like to talk about?",
      parentId: null,
      branchId: "main"
    });

    this.currentBranch.push(0);
    this.branches.add("main");
  }

  addMessage(message) {
    this.messages.set(message.id, message);
    return message.id;
  }

  getMessage(id) {
    return this.messages.get(id);
  }

  getCurrentHistory() {
    // Get messages in current branch
    return this.currentBranch.map(id => {
      const msg = this.messages.get(id);
      return { role: msg.role, content: msg.content };
    });
  }

  branchFrom(messageId) {
    // Create a new branch starting from messageId
    const branchId = `branch-${Date.now()}`;
    this.branches.add(branchId);

    // Build history up to this message
    const newBranch = [];
    let currentId = messageId;

    while (currentId !== null) {
      newBranch.unshift(currentId);
      const msg = this.messages.get(currentId);
      currentId = msg.parentId;
    }

    this.currentBranch = newBranch;
    return branchId;
  }

  toggleBookmark(messageId) {
    if (this.bookmarks.has(messageId)) {
      this.bookmarks.delete(messageId);
      return false;
    } else {
      this.bookmarks.add(messageId);
      return true;
    }
  }

  getStats() {
    let totalWords = 0;
    this.messages.forEach(msg => {
      if (msg.role === "assistant" || msg.role === "user") {
        totalWords += msg.content.split(/\s+/).length;
      }
    });

    return {
      messages: this.messages.size,
      branches: this.branches.size,
      words: totalWords
    };
  }
}

// Initialize conversation tree
const conversation = new ConversationTree();
let isProcessing = false;
let editingMessageId = null;

// ============================================================================
// UI Event Handlers
// ============================================================================

// Auto-resize textarea
userInput.addEventListener("input", function () {
  this.style.height = "auto";
  this.style.height = this.scrollHeight + "px";
});

// Send message on Enter (without Shift)
userInput.addEventListener("keydown", function (e) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// Send button click
sendButton.addEventListener("click", sendMessage);

// Persona selector change
personaSelector.addEventListener("change", function() {
  conversation.currentPersona = this.value;
  showNotification(`Switched to ${PERSONAS[this.value].name} persona`);
});

// Toggle sidebar
toggleSidebarBtn.addEventListener("click", function() {
  sidebar.classList.toggle("hidden");
});

// New chat
newChatBtn.addEventListener("click", function() {
  if (confirm("Start a new conversation? Current chat will be lost.")) {
    location.reload();
  }
});

// Message actions delegation
chatMessages.addEventListener("click", function(e) {
  const btn = e.target.closest(".message-btn");
  if (!btn) return;

  const wrapper = btn.closest(".message-wrapper");
  const messageId = parseInt(wrapper.dataset.messageId);
  const action = btn.dataset.action;

  if (action === "bookmark") {
    toggleBookmark(messageId);
  } else if (action === "branch") {
    branchFromMessage(messageId);
  } else if (action === "edit") {
    editMessage(messageId);
  }
});

// Bookmark list click
bookmarksList.addEventListener("click", function(e) {
  const bookmarkItem = e.target.closest(".bookmark-item");
  if (!bookmarkItem) return;

  const messageId = parseInt(bookmarkItem.dataset.messageId);
  scrollToMessage(messageId);
});

// ============================================================================
// Core Functions
// ============================================================================

async function sendMessage(messageContent = null, fromMessageId = null) {
  const message = messageContent || userInput.value.trim();

  if (message === "" || isProcessing) return;

  // Set processing state
  isProcessing = true;
  userInput.disabled = true;
  sendButton.disabled = true;

  // Clear input if from user input
  if (!messageContent) {
    userInput.value = "";
    userInput.style.height = "auto";
  }

  // Determine parent for this message
  const parentId = fromMessageId !== null
    ? fromMessageId
    : conversation.currentBranch[conversation.currentBranch.length - 1];

  // Add user message to conversation tree
  const userMsgId = conversation.messageCounter++;
  conversation.addMessage({
    id: userMsgId,
    role: "user",
    content: message,
    parentId: parentId,
    branchId: conversation.currentBranch[0] // inherit branch
  });
  conversation.currentBranch.push(userMsgId);

  // Add to UI
  addMessageToUI(userMsgId, "user", message);

  // Show typing indicator
  typingIndicator.classList.add("visible");

  try {
    // Prepare messages for API with current persona
    const history = conversation.getCurrentHistory();
    const persona = PERSONAS[conversation.currentPersona];

    // Add system prompt
    const messages = [
      { role: "system", content: persona.prompt },
      ...history
    ];

    // Create assistant response element
    const assistantMsgId = conversation.messageCounter++;
    const responseElement = createMessageElement(assistantMsgId, "assistant", "");
    chatMessages.appendChild(responseElement);
    scrollToBottom();

    // Send request to API
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messages }),
    });

    if (!response.ok) {
      throw new Error("Failed to get response");
    }

    // Process streaming response
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let responseText = "";

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n");

      for (const line of lines) {
        try {
          const jsonData = JSON.parse(line);
          if (jsonData.response) {
            responseText += jsonData.response;
            const msgEl = responseElement.querySelector(".message p");
            msgEl.textContent = responseText;
            scrollToBottom();
          }
        } catch (e) {
          // Ignore parse errors for incomplete JSON
        }
      }
    }

    // Add completed response to conversation tree
    conversation.addMessage({
      id: assistantMsgId,
      role: "assistant",
      content: responseText,
      parentId: userMsgId,
      branchId: conversation.currentBranch[0]
    });
    conversation.currentBranch.push(assistantMsgId);

    // Update stats
    updateStats();

  } catch (error) {
    console.error("Error:", error);
    const errorMsgId = conversation.messageCounter++;
    addMessageToUI(errorMsgId, "assistant", "Sorry, there was an error processing your request.");
  } finally {
    typingIndicator.classList.remove("visible");
    isProcessing = false;
    userInput.disabled = false;
    sendButton.disabled = false;
    userInput.focus();
  }
}

function addMessageToUI(messageId, role, content) {
  const messageEl = createMessageElement(messageId, role, content);
  chatMessages.appendChild(messageEl);
  scrollToBottom();
}

function createMessageElement(messageId, role, content) {
  const wrapper = document.createElement("div");
  wrapper.className = "message-wrapper";
  wrapper.dataset.messageId = messageId;

  const message = document.createElement("div");
  message.className = `message ${role}-message`;
  message.innerHTML = `<p>${content}</p>`;

  const actions = document.createElement("div");
  actions.className = "message-actions";

  // Bookmark button
  const bookmarkBtn = document.createElement("button");
  bookmarkBtn.className = "message-btn";
  bookmarkBtn.title = "Bookmark";
  bookmarkBtn.dataset.action = "bookmark";
  bookmarkBtn.textContent = "⭐";

  // Branch button
  const branchBtn = document.createElement("button");
  branchBtn.className = "message-btn";
  branchBtn.title = "Branch from here";
  branchBtn.dataset.action = "branch";
  branchBtn.textContent = "🌿";

  // Edit button (only for user messages)
  if (role === "user") {
    const editBtn = document.createElement("button");
    editBtn.className = "message-btn";
    editBtn.title = "Edit message";
    editBtn.dataset.action = "edit";
    editBtn.textContent = "✏️";
    actions.appendChild(editBtn);
  }

  actions.appendChild(bookmarkBtn);
  actions.appendChild(branchBtn);

  wrapper.appendChild(message);
  wrapper.appendChild(actions);

  return wrapper;
}

function toggleBookmark(messageId) {
  const isBookmarked = conversation.toggleBookmark(messageId);

  // Update button state
  const wrapper = document.querySelector(`[data-message-id="${messageId}"]`);
  const bookmarkBtn = wrapper.querySelector('[data-action="bookmark"]');
  bookmarkBtn.classList.toggle("bookmarked", isBookmarked);

  // Update bookmarks list
  updateBookmarksList();

  showNotification(isBookmarked ? "Bookmark added" : "Bookmark removed");
}

function updateBookmarksList() {
  if (conversation.bookmarks.size === 0) {
    bookmarksList.innerHTML = '<div class="empty-state">No bookmarks yet</div>';
    return;
  }

  bookmarksList.innerHTML = "";

  conversation.bookmarks.forEach(messageId => {
    const message = conversation.getMessage(messageId);
    const item = document.createElement("div");
    item.className = "bookmark-item";
    item.dataset.messageId = messageId;

    const preview = message.content.substring(0, 80);
    const text = preview.length < message.content.length ? preview + "..." : preview;

    item.innerHTML = `
      <div class="bookmark-item-text">${text}</div>
      <div style="font-size: 0.75rem; color: var(--text-light); margin-top: 0.25rem;">
        ${message.role}
      </div>
    `;

    bookmarksList.appendChild(item);
  });
}

function branchFromMessage(messageId) {
  const branchId = conversation.branchFrom(messageId);

  // Clear UI after this message
  const wrapper = document.querySelector(`[data-message-id="${messageId}"]`);
  let nextElement = wrapper.nextElementSibling;

  while (nextElement) {
    const toRemove = nextElement;
    nextElement = nextElement.nextElementSibling;
    toRemove.remove();
  }

  // Add branch indicator
  const message = wrapper.querySelector(".message");
  const existing = message.querySelector(".branch-indicator");
  if (!existing) {
    const indicator = document.createElement("span");
    indicator.className = "branch-indicator";
    indicator.textContent = `Branch ${conversation.branches.size}`;
    message.querySelector("p").appendChild(indicator);
  }

  updateStats();
  showNotification("New branch created! Continue the conversation from here.");
}

function editMessage(messageId) {
  if (editingMessageId !== null) {
    showNotification("Already editing a message");
    return;
  }

  editingMessageId = messageId;
  const message = conversation.getMessage(messageId);
  const wrapper = document.querySelector(`[data-message-id="${messageId}"]`);
  const messageEl = wrapper.querySelector(".message");

  // Store original content
  const originalContent = message.content;

  // Create edit UI
  messageEl.classList.add("edit-mode");
  messageEl.innerHTML = `
    <textarea class="edit-textarea">${originalContent}</textarea>
    <div class="edit-actions">
      <button class="btn-small btn-secondary" onclick="cancelEdit(${messageId}, \`${originalContent.replace(/`/g, '\\`')}\`)">Cancel</button>
      <button class="btn-small btn-primary" onclick="saveEdit(${messageId})">Save & Regenerate</button>
    </div>
  `;

  messageEl.querySelector("textarea").focus();
}

window.cancelEdit = function(messageId, originalContent) {
  editingMessageId = null;
  const wrapper = document.querySelector(`[data-message-id="${messageId}"]`);
  const messageEl = wrapper.querySelector(".message");

  messageEl.classList.remove("edit-mode");
  messageEl.innerHTML = `<p>${originalContent}</p>`;
};

window.saveEdit = async function(messageId) {
  const wrapper = document.querySelector(`[data-message-id="${messageId}"]`);
  const textarea = wrapper.querySelector(".edit-textarea");
  const newContent = textarea.value.trim();

  if (newContent === "") {
    showNotification("Message cannot be empty");
    return;
  }

  // Update message content
  const message = conversation.getMessage(messageId);
  message.content = newContent;

  // Restore UI
  const messageEl = wrapper.querySelector(".message");
  messageEl.classList.remove("edit-mode");
  messageEl.innerHTML = `<p>${newContent}</p>`;

  editingMessageId = null;

  // Clear all messages after this one
  let nextElement = wrapper.nextElementSibling;
  while (nextElement) {
    const toRemove = nextElement;
    nextElement = nextElement.nextElementSibling;
    toRemove.remove();
  }

  // Remove messages from conversation tree
  const indexInBranch = conversation.currentBranch.indexOf(messageId);
  conversation.currentBranch = conversation.currentBranch.slice(0, indexInBranch + 1);

  // Regenerate response from this point
  await sendMessage(newContent, message.parentId);
};

function scrollToMessage(messageId) {
  const wrapper = document.querySelector(`[data-message-id="${messageId}"]`);
  if (wrapper) {
    wrapper.scrollIntoView({ behavior: "smooth", block: "center" });
    wrapper.style.animation = "none";
    setTimeout(() => {
      wrapper.style.animation = "slideIn 0.3s ease";
    }, 10);
  }
}

function scrollToBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function updateStats() {
  const stats = conversation.getStats();
  statMessages.textContent = stats.messages;
  statBranches.textContent = stats.branches;
  statWords.textContent = stats.words;
}

function showNotification(message) {
  // Simple console notification for now
  console.log("📢", message);
  // Could be enhanced with toast notifications
}

// ============================================================================
// Initialization
// ============================================================================

// Update initial stats
updateStats();

// Focus input
userInput.focus();

// Initialize bookmarks list
updateBookmarksList();

console.log("🌳 ConvoTree initialized!");
console.log("Features: Branching, Bookmarks, Personas, Editing, Stats");
