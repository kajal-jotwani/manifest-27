import { GoogleGenAI, Type } from "@google/genai";
import { Quote } from "../types";

const apiKey = import.meta.env.VITE_GEMINI_API_KEY || import.meta.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

export class GeminiService {
  async generateQuotes(category: string): Promise<Quote[]> {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Generate 3 short, punchy, Gen-Z aesthetic manifestation quotes for the category: ${category}. Keep them under 10 words. Provide results as JSON.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING },
                author: { type: Type.STRING }
              },
              required: ["text", "author"]
            }
          }
        }
      });
      const jsonStr = response.text?.trim() || "[]";
      return JSON.parse(jsonStr);
    } catch (error) {
      console.error("Error generating quotes:", error);
      return [{ text: "Manifesting the highest version of myself.", author: "Manifest 2025" }];
    }
  }

  async generateImage(prompt: string): Promise<string | null> {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [{ text: `A highly aesthetic, ${prompt}, Pinterest vision board style, high resolution, soft lighting, Gen-Z core.` }],
        },
      });

      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        }
      }
      return null;
    } catch (error) {
      console.error("Error generating image:", error);
      return null;
    }
  }
}

export const gemini = new GeminiService();

