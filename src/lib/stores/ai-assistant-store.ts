import { create } from "zustand";

interface AIAssistantState {
  businessId: string | null;
  isGenerating: boolean;
  activeConversationId: string | null;
  businessDataEnabled: boolean;
  isDrawerOpen: boolean;
  selectedActionPrompt: string | null;

  // Actions
  syncBusinessId: (businessId: string | null) => void;
  setGenerating: (isGenerating: boolean) => void;
  setActiveConversationId: (id: string | null) => void;
  setBusinessDataEnabled: (enabled: boolean) => void;
  setDrawerOpen: (open: boolean) => void;
  toggleDrawer: () => void;
  setSelectedActionPrompt: (prompt: string | null) => void;
  resetAssistant: () => void;
}

export const useAIAssistantStore = create<AIAssistantState>((set) => ({
  businessId: null,
  isGenerating: false,
  activeConversationId: null,
  businessDataEnabled: true,
  isDrawerOpen: false,
  selectedActionPrompt: null,

  syncBusinessId: (businessId) =>
    set((state) =>
      state.businessId === businessId
        ? state
        : {
            businessId,
            activeConversationId: null,
            selectedActionPrompt: null,
            isGenerating: false,
          }
    ),
  setGenerating: (isGenerating) => set({ isGenerating }),
  setActiveConversationId: (activeConversationId) => set({ activeConversationId }),
  setBusinessDataEnabled: (businessDataEnabled) => set({ businessDataEnabled }),
  setDrawerOpen: (isDrawerOpen) => set({ isDrawerOpen }),
  toggleDrawer: () => set((state) => ({ isDrawerOpen: !state.isDrawerOpen })),
  setSelectedActionPrompt: (selectedActionPrompt) => set({ selectedActionPrompt }),
  resetAssistant: () =>
    set({
      businessId: null,
      isGenerating: false,
      activeConversationId: null,
      businessDataEnabled: true,
      isDrawerOpen: false,
      selectedActionPrompt: null,
    }),
}));
