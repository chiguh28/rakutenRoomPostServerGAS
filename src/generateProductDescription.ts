import OpenAI from "openai";
import { configManager } from './config';

export async function generateProductDescription(
  catchcopy: string,
  itemName: string
) {
  const config = configManager.getConfig();
  const openai = new OpenAI({ 
    baseURL: `${config.lmStudio.url}/v1`,
    apiKey: "lm-studio" // LM Studioではダミーキーで動作
  });

  try {
    const prompt = `${config.prompts.roleContent}

以下は良い例です：
${config.prompts.assistantContent}

以下の商品をあなたは購入しました。主婦が購入したくなるような魅力的でフレンドリーな文章を感想を含めて書いてください。
250字以内に収めてください。

以下、商品の特徴
${catchcopy}
${itemName}

`;

    const completion = await openai.chat.completions.create({
      messages: [
        { role: "user", content: prompt },
      ],
      model: config.lmStudio.model,
    });

    return completion?.choices[0]?.message?.content?.trim();
  } catch (error) {
    console.error("Error generating product description:", error);
    return "";
  }
}
