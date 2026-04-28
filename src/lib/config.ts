import fs from 'fs';
import path from 'path';

const CONFIG_PATH = path.join(process.cwd(), 'prompt_data.json');

export interface ChatbotConfig {
  systemPrompt: string;
  ragContext: string;
  initialMessage: string;
  testPhone: string;
  temperature: number;
}

export function getConfig(): ChatbotConfig {
  try {
    const data = fs.readFileSync(CONFIG_PATH, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading config file:', error);
    return {
      systemPrompt: '',
      ragContext: '',
      initialMessage: '',
      testPhone: '',
      temperature: 0.7,
    };
  }
}

export function saveConfig(config: ChatbotConfig): void {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8');
  } catch (error) {
    console.error('Error saving config file:', error);
    throw new Error('Failed to save configuration');
  }
}
