/**
 * The automated readers that feed AI assistants and answer engines, by company.
 * "search" agents decide whether the site can be found and quoted in answers.
 * "user" agents fetch a page when a person asks an assistant about it.
 * "training" agents collect text to train models; blocking them does not remove the site from answers,
 * except for Google-Extended: without it the Gemini app no longer looks the site up.
 * robots.txt already admits every agent through its general rule. Naming each one states the policy
 * outright, and lets the owner close training on its own from Site settings.
 */
/** "engine": an ordinary search engine's crawler. It is named for clarity and can never be switched off from the admin. */
export type AgentUse = 'engine' | 'search' | 'user' | 'training'
export const AI_AGENTS: { company: string; agent: string; use: AgentUse }[] = [
  { company: 'OpenAI (ChatGPT)', agent: 'OAI-SearchBot', use: 'search' },
  { company: 'OpenAI (ChatGPT)', agent: 'ChatGPT-User', use: 'user' },
  { company: 'OpenAI (ChatGPT)', agent: 'GPTBot', use: 'training' },
  { company: 'Anthropic (Claude)', agent: 'Claude-SearchBot', use: 'search' },
  { company: 'Anthropic (Claude)', agent: 'Claude-User', use: 'user' },
  { company: 'Anthropic (Claude)', agent: 'ClaudeBot', use: 'training' },
  { company: 'Perplexity', agent: 'PerplexityBot', use: 'search' },
  { company: 'Perplexity', agent: 'Perplexity-User', use: 'user' },
  { company: 'Google (Gemini, AI Overviews)', agent: 'Googlebot', use: 'engine' },
  { company: 'Google (Gemini, AI Overviews)', agent: 'Google-Extended', use: 'training' },
  { company: 'Google (Gemini, AI Overviews)', agent: 'Google-CloudVertexBot', use: 'training' },
  { company: 'Microsoft (Copilot, Bing)', agent: 'Bingbot', use: 'engine' },
  { company: 'Apple (Siri, Spotlight)', agent: 'Applebot', use: 'engine' },
  { company: 'Apple (Siri, Spotlight)', agent: 'Applebot-Extended', use: 'training' },
  { company: 'Meta (Meta AI)', agent: 'meta-externalfetcher', use: 'user' },
  { company: 'Meta (Meta AI)', agent: 'meta-externalagent', use: 'training' },
  { company: 'Amazon (Alexa)', agent: 'Amazonbot', use: 'engine' },
  { company: 'DuckDuckGo', agent: 'DuckDuckBot', use: 'engine' },
  { company: 'DuckDuckGo', agent: 'DuckAssistBot', use: 'user' },
  { company: 'Mistral (Le Chat)', agent: 'MistralAI-User', use: 'user' },
  { company: 'You.com', agent: 'YouBot', use: 'search' },
  { company: 'Kagi', agent: 'Kagibot', use: 'search' },
  { company: 'Cohere', agent: 'cohere-ai', use: 'user' },
  { company: 'Cohere', agent: 'cohere-training-data-crawler', use: 'training' },
  { company: 'Common Crawl (used by many models)', agent: 'CCBot', use: 'training' },
  { company: 'ByteDance (Doubao)', agent: 'Bytespider', use: 'training' },
  { company: 'Huawei (Petal Search)', agent: 'PetalBot', use: 'engine' },
  { company: 'Diffbot', agent: 'Diffbot', use: 'training' },
]
