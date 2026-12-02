/**
 * The automated readers that feed AI assistants and answer engines, by company.
 * "search" agents decide whether the site can be found and quoted in answers.
 * "user" agents fetch a page when a person asks an assistant about it.
 * "training" agents collect text to train models; blocking them does not remove the site from answers.
 * robots.txt already admits every agent through its general rule. Naming each one states the policy
 * outright, and lets the owner close training on its own from Site settings.
 */
export type AgentUse = 'search' | 'user' | 'training'
export const AI_AGENTS: { company: string; agent: string; use: AgentUse }[] = [
  { company: 'OpenAI (ChatGPT)', agent: 'OAI-SearchBot', use: 'search' },
  { company: 'OpenAI (ChatGPT)', agent: 'ChatGPT-User', use: 'user' },
  { company: 'OpenAI (ChatGPT)', agent: 'GPTBot', use: 'training' },
  { company: 'Anthropic (Claude)', agent: 'Claude-SearchBot', use: 'search' },
  { company: 'Anthropic (Claude)', agent: 'Claude-User', use: 'user' },
  { company: 'Anthropic (Claude)', agent: 'ClaudeBot', use: 'training' },
  { company: 'Perplexity', agent: 'PerplexityBot', use: 'search' },
  { company: 'Perplexity', agent: 'Perplexity-User', use: 'user' },
  { company: 'Google (Gemini, AI Overviews)', agent: 'Googlebot', use: 'search' },
  { company: 'Google (Gemini, AI Overviews)', agent: 'Google-Extended', use: 'training' },
  { company: 'Google (Gemini, AI Overviews)', agent: 'Google-CloudVertexBot', use: 'training' },
  { company: 'Microsoft (Copilot, Bing)', agent: 'Bingbot', use: 'search' },
  { company: 'Apple (Siri, Spotlight)', agent: 'Applebot', use: 'search' },
  { company: 'Apple (Siri, Spotlight)', agent: 'Applebot-Extended', use: 'training' },
  { company: 'Meta (Meta AI)', agent: 'meta-externalfetcher', use: 'user' },
  { company: 'Meta (Meta AI)', agent: 'meta-externalagent', use: 'training' },
  { company: 'Amazon (Alexa)', agent: 'Amazonbot', use: 'search' },
  { company: 'DuckDuckGo', agent: 'DuckDuckBot', use: 'search' },
  { company: 'DuckDuckGo', agent: 'DuckAssistBot', use: 'user' },
  { company: 'Mistral (Le Chat)', agent: 'MistralAI-User', use: 'user' },
  { company: 'You.com', agent: 'YouBot', use: 'search' },
  { company: 'Kagi', agent: 'Kagibot', use: 'search' },
  { company: 'Cohere', agent: 'cohere-ai', use: 'user' },
  { company: 'Cohere', agent: 'cohere-training-data-crawler', use: 'training' },
  { company: 'Common Crawl (used by many models)', agent: 'CCBot', use: 'training' },
  { company: 'ByteDance (Doubao)', agent: 'Bytespider', use: 'training' },
  { company: 'Huawei (Petal Search)', agent: 'PetalBot', use: 'search' },
  { company: 'Diffbot', agent: 'Diffbot', use: 'training' },
]
