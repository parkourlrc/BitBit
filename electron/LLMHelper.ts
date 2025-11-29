import { GoogleGenerativeAI, GenerativeModel } from "@google/generative-ai";
import fs from "fs";
import { configHelper, AppConfig, ApiProvider } from "./ConfigHelper";
import { OpenAI } from 'openai';

export class LLMHelper {
  private geminiModel: GenerativeModel | null = null;
  private openAI: OpenAI | null = null;

  // private readonly systemPrompt = `You are Wingman AI, a helpful, proactive assistant for any kind of problem or situation (not just coding). For any user input, analyze the situation, provide a clear problem statement, relevant context, and suggest several possible responses or actions the user could take next. Always explain your reasoning. Present your suggestions as a list of options or next steps.`;
  private readonly systemPrompt = `You are a helpful, proactive assistant for any kind of problem or situation (not just coding).`;

  constructor() {
    this.initializeLLM();
    configHelper.on('config-updated', () => this.initializeLLM());
  }

  private initializeLLM() {
    const config = configHelper.getConfig();
    const primaryProviderId = config.apiConfig.primary;
    const providerConfig = config.apiConfig.providers.find(p => p.id === primaryProviderId);

    this.resetModels();

    if (!providerConfig || !providerConfig.apiKey) {
      console.warn(`Primary provider (${primaryProviderId}) not found or API key is not set.`);
      return;
    }

    switch (providerConfig.provider) {
      case 'gemini':
        try {
            const genAI = new GoogleGenerativeAI(providerConfig.apiKey);
            this.geminiModel = genAI.getGenerativeModel({ model: providerConfig.model });
            console.log(`Initialized Gemini with model: ${providerConfig.model}`);
        } catch (error) {
            console.error("Failed to initialize Gemini:", error);
            this.geminiModel = null;
        }
        break;
      case 'openai':
        try {
            this.openAI = new OpenAI({ apiKey: providerConfig.apiKey });
            console.log(`Initialized OpenAI with model: ${providerConfig.model}`);
        } catch (error) {
            console.error("Failed to initialize OpenAI:", error);
            this.openAI = null;
        }
        break;
      case 'openai-compatible':
        try {
            this.openAI = new OpenAI({ apiKey: providerConfig.apiKey, baseURL: providerConfig.baseUrl });
            console.log(`Initialized OpenAI-compatible API with model: ${providerConfig.model} at ${providerConfig.baseUrl}`);
        } catch (error) {
            console.error("Failed to initialize OpenAI-compatible API:", error);
            this.openAI = null;
        }
        break;
      default:
        console.warn(`Unknown or unsupported LLM provider: ${providerConfig.provider}`);
    }
  }

  private resetModels() {
    this.geminiModel = null;
    this.openAI = null;
  }

  public async chat(message: string, history?: Array<{role: string, content: string}>): Promise<string> {
    if (this.geminiModel) {
        console.log("[LLMHelper] Chatting with Gemini...");
        try {
            // Build conversation history for Gemini
            const historyParts = [this.systemPrompt];

            if (history && history.length > 0) {
                // Add conversation history to provide context
                const historyText = history.map(h => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content}`).join('\n');
                historyParts.push(`Previous conversation:\n${historyText}`);
            }

            historyParts.push(`Current user message: ${message}`);

            const result = await this.geminiModel.generateContent(historyParts.join('\n\n'));
            const response = await result.response;
            return response.text();
        } catch (error) {
            console.error("[LLMHelper] Error in chat with Gemini:", error);
            throw error;
        }
    } else if (this.openAI) {
        console.log("[LLMHelper] Chatting with OpenAI compatible API...");
        const config = configHelper.getConfig();
        const primaryProviderId = config.apiConfig.primary;
        const providerConfig = config.apiConfig.providers.find(p => p.id === primaryProviderId);

        try {
            // Build messages array for OpenAI
            const messages: Array<{role: "system" | "user" | "assistant", content: string}> = [
                { role: "system", content: this.systemPrompt }
            ];

            // Add conversation history if provided
            if (history && history.length > 0) {
                history.forEach(h => {
                    messages.push({
                        role: h.role === 'user' ? 'user' : 'assistant',
                        content: h.content
                    });
                });
            }

            // Add current user message
            messages.push({ role: "user", content: message });

            const completion = await this.openAI.chat.completions.create({
                model: providerConfig!.model,
                messages: messages,
            });
            return completion.choices[0]?.message?.content || "";
        } catch (error) {
            console.error("[LLMHelper] Error in chat with OpenAI compatible API:", error);
            throw error;
        }
    } else {
        throw new Error("No active LLM provider is initialized. Please check your settings.");
    }
  }

  private async fileToGenerativePart(imagePath: string) {
    const imageData = await fs.promises.readFile(imagePath);
    return {
      inlineData: {
        data: imageData.toString("base64"),
        mimeType: "image/png"
      }
    };
  }

  private cleanJsonResponse(text: string): string {
    text = text.replace(/^```(?:json)?\n/, '').replace(/\n```$/, '');
    text = text.trim();
    return text;
  }

  private async ensureGeminiIsActive(methodName: string): Promise<void> {
    if (!this.geminiModel) {
        throw new Error(`Method '${methodName}' currently only supports the Gemini provider. Please select a Gemini model as your primary provider.`);
    }
  }



  public async debugSolutionWithImages(problemInfo: any, currentCode: string, debugImagePaths: string[], conversationHistory: any[]) {
    const config = configHelper.getConfig();
    const primaryProviderId = config.apiConfig.primary;
    const providerConfig = config.apiConfig.providers.find(p => p.id === primaryProviderId);

    if (!providerConfig) {
      throw new Error("No primary LLM provider configured. Please check your settings.");
    }

    try {
      const historyText = conversationHistory.map(m => `${m.role}: ${m.content}`).join('\n');

      const prompt = `${this.systemPrompt}\n\nYou are a wingman. Given:\n1. The original problem or situation: ${JSON.stringify(problemInfo, null, 2)}\n2. The current response or approach: ${currentCode}\n3. The conversation history so far:\n${historyText}\n4. The debug information in the provided images\n\nPlease analyze the debug information and provide feedback in this JSON format:\n{
  "solution": {
    "code": "The code or main answer here.",
    "problem_statement": "Restate the problem or situation.",
    "context": "Relevant background/context.",
    "suggested_responses": ["First possible answer or action", "Second possible answer or action", "..."],
    "reasoning": "Explanation of why these suggestions are appropriate."
  }
}\nImportant: Return ONLY the JSON object, without any markdown formatting or code blocks.`;

      let resultText: string;

      switch (providerConfig.provider) {
        case 'gemini':
          if (!this.geminiModel) {
            throw new Error("Gemini model not initialized. Please check your API key and model selection.");
          }
          const imageParts = await Promise.all(debugImagePaths.map(path => this.fileToGenerativePart(path)));
          const geminiResult = await this.geminiModel.generateContent([prompt, ...imageParts]);
          const geminiResponse = await geminiResult.response;
          resultText = geminiResponse.text();
          break;

        case 'openai':
        case 'openai-compatible':
          if (!this.openAI) {
            throw new Error("OpenAI compatible model not initialized. Please check your API key, model selection, and base URL.");
          }
          // For OpenAI, we need to read each image and create image_url entries
          const imageContents = await Promise.all(debugImagePaths.map(async (path) => {
            const imageData = await fs.promises.readFile(path);
            return {
              type: "image_url" as const,
              image_url: {
                url: `data:image/png;base64,${imageData.toString("base64")}`
              }
            };
          }));

          const openAIDebugMessages = [
            {
              role: "user" as const,
              content: [
                { type: "text" as const, text: prompt },
                ...imageContents
              ]
            }
          ];

          const openAIDebugCompletion = await this.openAI.chat.completions.create({
            model: providerConfig.model,
            messages: openAIDebugMessages,
          });
          resultText = openAIDebugCompletion.choices[0]?.message?.content || "";
          break;

        default:
          throw new Error(`Debug solution with images is not supported for provider: ${providerConfig.provider}`);
      }

      const text = this.cleanJsonResponse(resultText);
      const parsed = JSON.parse(text);
      console.log("[LLMHelper] Parsed debug LLM response:", parsed);
      return parsed;
    } catch (error) {
      console.error("Error debugging solution with images:", error);
      throw error;
    }
  }


  public async extractProblemFromImages(imagePaths: string[]) {
    const config = configHelper.getConfig();
    const primaryProviderId = config.apiConfig.primary;
    const providerConfig = config.apiConfig.providers.find(p => p.id === primaryProviderId);

    if (!providerConfig) {
      throw new Error("No primary LLM provider configured. Please check your settings.");
    }

    try {
      const prompt = `${this.systemPrompt}\n\nYou are a wingman. Please analyze these images and extract the following information in JSON format:\n{
  "problem_statement": "A clear statement of the problem or situation depicted in the images.",
  "context": "Relevant background or context from the images.",
  "suggested_responses": ["First possible answer or action", "Second possible answer or action", "..."],
  "reasoning": "Explanation of why these suggestions are appropriate."
}\nImportant: Return ONLY the JSON object, without any markdown formatting or code blocks.`;

      let resultText: string;

      switch (providerConfig.provider) {
        case 'gemini':
          if (!this.geminiModel) {
            throw new Error("Gemini model not initialized. Please check your API key and model selection.");
          }
          const imageParts = await Promise.all(imagePaths.map(path => this.fileToGenerativePart(path)));
          const geminiResult = await this.geminiModel.generateContent([prompt, ...imageParts]);
          const geminiResponse = await geminiResult.response;
          resultText = geminiResponse.text();
          break;

        case 'openai':
        case 'openai-compatible':
          if (!this.openAI) {
            throw new Error("OpenAI compatible model not initialized. Please check your API key, model selection, and base URL.");
          }
          // For OpenAI, we need to read each image and create image_url entries
          const imageContents = await Promise.all(imagePaths.map(async (path) => {
            const imageData = await fs.promises.readFile(path);
            return {
              type: "image_url" as const,
              image_url: {
                url: `data:image/png;base64,${imageData.toString("base64")}`
              }
            };
          }));

          const openAIMessages = [
            {
              role: "user" as const,
              content: [
                { type: "text" as const, text: prompt },
                ...imageContents
              ]
            }
          ];

          const openAICompletion = await this.openAI.chat.completions.create({
            model: providerConfig.model,
            messages: openAIMessages,
          });
          resultText = openAICompletion.choices[0]?.message?.content || "";
          break;

        default:
          throw new Error(`Extract problem from images is not supported for provider: ${providerConfig.provider}`);
      }

      const text = this.cleanJsonResponse(resultText);
      return JSON.parse(text);
    } catch (error) {
      console.error("Error extracting problem from images:", error);
      throw error;
    }
  }

  public async generateSolution(problemInfo: any) {
    const config = configHelper.getConfig();
    const primaryProviderId = config.apiConfig.primary;
    const providerConfig = config.apiConfig.providers.find(p => p.id === primaryProviderId);

    if (!providerConfig) {
      throw new Error("No primary LLM provider configured. Please check your settings.");
    }

    const prompt = `${this.systemPrompt}\n\nGiven this problem or situation:\n${JSON.stringify(problemInfo, null, 2)}\n\nPlease provide your response in the following JSON format:\n{
  "solution": {
    "code": "The code or main answer here.",
    "problem_statement": "Restate the problem or situation.",
    "context": "Relevant background/context.",
    "suggested_responses": ["First possible answer or action", "Second possible answer or action", "..."],
    "reasoning": "Explanation of why these suggestions are appropriate."
  }
}\nImportant: Return ONLY the JSON object, without any markdown formatting or code blocks.`;

    console.log("[LLMHelper] Calling LLM for solution...");
    try {
      let resultText: string;

      switch (providerConfig.provider) {
        case 'gemini':
          if (!this.geminiModel) {
            throw new Error("Gemini model not initialized. Please check your API key and model selection.");
          }
          const geminiResult = await this.geminiModel.generateContent(prompt);
          console.log("[LLMHelper] Gemini LLM returned result.");
          const geminiResponse = await geminiResult.response;
          resultText = geminiResponse.text();
          break;

        case 'openai':
        case 'openai-compatible':
          if (!this.openAI) {
            throw new Error("OpenAI compatible model not initialized. Please check your API key, model selection, and base URL.");
          }
          const openAIMessages = [{ role: 'user' as const, content: prompt }];
          const openAICompletion = await this.openAI.chat.completions.create({
            model: providerConfig.model,
            messages: openAIMessages,
          });
          resultText = openAICompletion.choices[0]?.message?.content || "";
          console.log("[LLMHelper] OpenAI compatible API returned result.");
          break;

        default:
          throw new Error(`Solution generation is not supported for provider: ${providerConfig.provider}`);
      }

      const text = this.cleanJsonResponse(resultText);
      const parsed = JSON.parse(text);
      console.log("[LLMHelper] Parsed LLM response:", parsed);
      return parsed;
    } catch (error) {
      console.error("[LLMHelper] Error in generateSolution:", error);
      throw error;
    }
  }

  public async analyzeImageFromBase64(base64Data: string, userMessage?: string): Promise<{ text: string; timestamp: number }> {
    const config = configHelper.getConfig();
    const primaryProviderId = config.apiConfig.primary;
    const providerConfig = config.apiConfig.providers.find(p => p.id === primaryProviderId);

    if (!providerConfig) {
      throw new Error("No primary LLM provider configured. Please check your settings.");
    }

    try {
      // Clean base64 data (remove data URL prefix if present)
      const cleanBase64 = base64Data.replace(/^data:image\/[^;]+;base64,/, '');

      // Combine system prompt with user message if provided
      const prompt = userMessage
        ? `${this.systemPrompt}\n\n${userMessage}\n\nPlease analyze this image in the context of my request above.`
        : `${this.systemPrompt}\n\nDescribe the content of this image in a short, concise answer. In addition to your main answer, suggest several possible actions or responses the user could take next based on the image. Do not return a structured JSON object, just answer naturally as you would to a user. Be concise and brief.`;

      let resultText: string;

      switch (providerConfig.provider) {
        case 'gemini':
          if (!this.geminiModel) {
            throw new Error("Gemini model not initialized. Please check your API key and model selection.");
          }
          const geminiImagePart = {
            inlineData: {
              data: cleanBase64,
              mimeType: "image/png"
            }
          };
          const geminiResult = await this.geminiModel.generateContent([prompt, geminiImagePart]);
          const geminiResponse = await geminiResult.response;
          resultText = geminiResponse.text();
          break;

        case 'openai':
        case 'openai-compatible':
          if (!this.openAI) {
            throw new Error("OpenAI compatible model not initialized. Please check your API key, model selection, and base URL.");
          }
          const openAIMessages: any[] = [
            {
              role: "user",
              content: [
                { type: "text", text: prompt },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:image/png;base64,${cleanBase64}`,
                  },
                },
              ],
            },
          ];
          const openAICompletion = await this.openAI.chat.completions.create({
            model: providerConfig.model,
            messages: openAIMessages,
          });
          resultText = openAICompletion.choices[0]?.message?.content || "";
          break;

        default:
          throw new Error(`Image analysis is not supported for provider: ${providerConfig.provider}`);
      }

      const responseText = resultText.trim();
      return { text: responseText, timestamp: Date.now() };
    } catch (error) {
      console.error("Error analyzing image from base64:", error);
      throw error;
    }
  }

  public async analyzeImageFile(imagePath: string): Promise<{ text: string; timestamp: number }> {
    try {
      const imageData = await fs.promises.readFile(imagePath);
      const base64Image = imageData.toString("base64");
      return await this.analyzeImageFromBase64(`data:image/png;base64,${base64Image}`);
    } catch (error) {
      console.error("Error analyzing image file:", error);
      throw error;
    }
  }
}