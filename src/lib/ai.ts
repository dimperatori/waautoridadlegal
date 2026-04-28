import { GoogleGenerativeAI } from '@google/generative-ai';

interface AIModelOptions {
  systemInstruction?: string;
  temperature?: number;
}

export async function getAIModel(options: AIModelOptions = {}) {
  const provider = process.env.AI_PROVIDER?.trim() === 'vertex' ? 'vertex' : 'google';
  const modelName = process.env.AI_MODEL || 'gemini-1.5-flash';
  const temperature = options.temperature !== undefined ? options.temperature : 0.7;
  const systemInstruction = options.systemInstruction;

  if (provider === 'vertex') {
    const { VertexAI } = await import('@google-cloud/vertexai');
    const projectId = process.env.GCP_PROJECT_ID;
    const location = process.env.GCP_LOCATION || 'us-central1';
    
    if (!projectId) {
      console.warn('GCP_PROJECT_ID is not set. Vertex AI might fail to initialize.');
    }

    const vertexAI = new VertexAI({ project: projectId || '', location });
    return vertexAI.getGenerativeModel({
      model: modelName,
      systemInstruction,
      generationConfig: { temperature },
    });
  } else {
    // Default to Google Generative AI
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is required when AI_PROVIDER is google');
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    return genAI.getGenerativeModel({
      model: modelName,
      systemInstruction,
      generationConfig: { temperature },
    });
  }
}

