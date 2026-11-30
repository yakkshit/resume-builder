/**
 * Deterministic Sorting Engines across all 6 core surfaces
 */

export const CANONICAL_VAULT_ORDER = [
  'Professional Summary',
  'Career Goals & Target Roles',
  'Core Skills & Competencies',
  'Selected Work Experience',
  'Notable Projects',
  'Education & Certifications',
  'Professional Links',
];

export const TEMPLATE_REGISTRY = [
  // Short keys (resumeTemplates mapping)
  'modern',
  'classic',
  'minimal',
  'professional',
  'elegant',
  'dark',
  'gradient',
  'two-column',
  'gradient-gray',
  'german-cv',
  'german-modern',
  'german-teal-wave',
  'german-slate-split',
  'german-rose-gold',
  'german-timeline-minimal',
  'german-burgundy-dual',
  'german-forest-slate',
  'ivy-league',
  'engineering-ats',
  'minimal-clean',
  'tech-modern',
  'multi-colour',
  'pokemon-trainer',
  'wizarding-scroll',
  'retro-pokedex',
  'cyberpunk-hud',
  // Component names / filenames
  'modern-pdf-template',
  'classic-pdf-template',
  'minimal-pdf-template',
  'professional-pdf-template',
  'elegant-pdf-template',
  'dark-pdf-template',
  'gradient-pdf-template',
  'two-column-pdf-template',
  'gradient-gray-pdf-template',
  'ivy-league-pdf-template',
  'minimal-clean-pdf-template',
  'tech-modern-pdf-template',
  'GermanLebenslaufTemplate',
  'GermanModernLebenslaufTemplate',
  'GermanTealWaveTemplate',
  'GermanSlateSplitTemplate',
  'GermanRoseGoldTemplate',
  'GermanTimelineMinimalTemplate',
  'GermanBurgundyDualTemplate',
  'GermanForestSlateTemplate',
  'RandomColourTemplate',
  'PokemonTrainerTemplate',
  'WizardingScrollTemplate',
  'RetroPokedexTemplate',
  'CyberpunkHUDTemplate',
];

export const PROVIDER_ORDER = [
  'Google',
  'Google Vertex',
  'OpenAI',
  'Anthropic',
  'xAI',
  'DeepSeek',
  'Groq',
  'Mistral',
  'Cohere',
  'Together AI',
  'Fireworks',
  'Alibaba',
  'DeepInfra',
  'Cerebras',
  'Hugging Face',
  'HuggingFace',
  'Moonshot AI',
  'Baseten',
  'CedzLabs Hosted',
  'Ollama',
  'Local/Custom',
  'OpenAI Compatible',
];

/**
 * 1. Sort chats by updatedAt DESC
 */
export function sortChats<T extends { updatedAt?: string | Date | number }>(chats: T[]): T[] {
  return [...chats].sort((a, b) => {
    const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    return timeB - timeA; // DESC
  });
}

/**
 * Group chats into Today and Previous 30 days
 */
export function groupChatsByDate<T extends { updatedAt?: string | Date | number }>(chats: T[]) {
  const sorted = sortChats(chats);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const thirtyDaysAgo = startOfToday - 30 * 24 * 60 * 60 * 1000;

  const todayChats: T[] = [];
  const previousChats: T[] = [];
  const olderChats: T[] = [];

  for (const chat of sorted) {
    const chatTime = chat.updatedAt ? new Date(chat.updatedAt).getTime() : 0;
    if (chatTime >= startOfToday) {
      todayChats.push(chat);
    } else if (chatTime >= thirtyDaysAgo) {
      previousChats.push(chat);
    } else {
      olderChats.push(chat);
    }
  }

  return { todayChats, previousChats, olderChats, sorted };
}

/**
 * 2. Sort wallet redemptions and activities by redeemedAt DESC
 */
export function sortWalletActivity<T extends { redeemedAt?: string | Date | number }>(activities: T[]): T[] {
  return [...activities].sort((a, b) => {
    const timeA = a.redeemedAt ? new Date(a.redeemedAt).getTime() : 0;
    const timeB = b.redeemedAt ? new Date(b.redeemedAt).getTime() : 0;
    return timeB - timeA; // DESC
  });
}

/**
 * 3. Sort memory vault sections in canonical order
 */
export function sortVaultSections<T extends { title: string }>(sections: T[]): T[] {
  return [...sections].sort((a, b) => {
    const indexA = CANONICAL_VAULT_ORDER.indexOf(a.title);
    const indexB = CANONICAL_VAULT_ORDER.indexOf(b.title);
    if (indexA === -1 && indexB === -1) return a.title.localeCompare(b.title);
    if (indexA === -1) return 1;
    if (indexB === -1) return -1;
    return indexA - indexB;
  });
}

/**
 * 4. Sort templates by fixed registry order
 */
export function sortTemplates<T extends { id: string; name?: string }>(templates: T[]): T[] {
  return [...templates].sort((a, b) => {
    const indexA = TEMPLATE_REGISTRY.indexOf(a.id);
    const indexB = TEMPLATE_REGISTRY.indexOf(b.id);
    if (indexA === -1 && indexB === -1) {
      const nameA = a.name || a.id;
      const nameB = b.name || b.id;
      return nameA.localeCompare(nameB);
    }
    if (indexA === -1) return 1;
    if (indexB === -1) return -1;
    return indexA - indexB;
  });
}

/**
 * 5. Sort MCP tools alphabetically within category
 */
export function sortTools<T extends { name: string; category?: string }>(tools: T[]): T[] {
  return [...tools].sort((a, b) => {
    const catA = a.category || "General";
    const catB = b.category || "General";
    if (catA !== catB) {
      return catA.localeCompare(catB);
    }
    return a.name.localeCompare(b.name);
  });
}

/**
 * 6. Sort models: provider groups in fixed order, models within each group newest-first
 */
export function sortModels<T extends { provider: string; name?: string; label?: string; value?: string }>(models: T[]): T[] {
  return [...models].sort((a, b) => {
    const providerIndexA = PROVIDER_ORDER.indexOf(a.provider);
    const providerIndexB = PROVIDER_ORDER.indexOf(b.provider);

    if (providerIndexA !== providerIndexB) {
      if (providerIndexA === -1) return 1;
      if (providerIndexB === -1) return -1;
      return providerIndexA - providerIndexB;
    }

    const nameA = a.name || a.label || a.value || "";
    const nameB = b.name || b.label || b.value || "";
    return nameB.localeCompare(nameA); // DESC (newest first)
  });
}
