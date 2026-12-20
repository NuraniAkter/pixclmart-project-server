import { productsCollection } from "../../config/db";
import env from "../../config/env";
import AppError from "../../errors/AppError";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";

function publicProduct(doc: Record<string, any>) {
  const { fileKey: _fileKey, ...rest } = doc;
  return { ...rest, id: String(doc._id), _id: undefined };
}

function fallbackRecommendations(
  products: Record<string, any>[],
  query: string,
  limit: number
) {
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((term) => term.length > 2);
  const scored = products.map((product) => {
    const haystack = [
      product.name,
      product.category,
      product.shortDescription,
      product.description,
      ...(product.tags || []),
      product.fileType,
      product.sellerName,
    ]
      .join(" ")
      .toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (haystack.includes(term)) score += 3;
      if (String(product.name || "").toLowerCase().includes(term)) score += 4;
      if ((product.tags || []).some((t: string) => t.toLowerCase().includes(term))) {
        score += 3;
      }
    }
    score += Number(product.rating || 0) * 0.6;
    score += Math.min(Number(product.totalSales || 0), 50) * 0.05;
    return { product, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(({ product }) => ({
    ...publicProduct(product),
    reason: `Matched your interest in "${query}" based on product details, tags and popularity.`,
  }));
}

export const recommendProducts = catchAsync(async (req, res) => {
  const query = String(req.body?.query || req.body?.q || "").trim();
  const limit = Math.min(6, Math.max(1, Number(req.body?.limit) || 4));
  if (query.length < 2 && !env.AI_API_KEY) {
    throw new AppError(400, "Please describe what kind of product you are looking for");
  }
  const products = await productsCollection()
    .find({ status: "Approved" })
    .sort({ totalSales: -1, rating: -1 })
    .limit(60)
    .toArray();

  if (!env.AI_API_KEY) {
    return sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "Recommendations generated with smart marketplace matching",
      data: {
        source: "fallback",
        recommendations: fallbackRecommendations(
          products as Record<string, any>[],
          query || "best digital products",
          limit
        ),
      },
    });
  }

  const catalog = products
    .map((p) => ({
      id: String(p._id),
      name: p.name,
      category: p.category,
      tags: p.tags,
      price: p.effectivePrice,
      rating: p.rating,
      sales: p.totalSales,
      description: p.shortDescription,
    }))
    .slice(0, 40);

  try {
    const aiRes = await fetch(`${env.AI_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.AI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.AI_MODEL,
        temperature: 0.3,
        messages: [
          {
            role: "system",
            content:
              'You are PixelMart\'s AI product recommendation assistant. Given a customer query and a catalog of digital products, pick the most relevant products (up to the requested limit). Respond ONLY with a JSON array like [{"id":"<product id>","reason":"<short reason>"}]. Never invent product ids.',
          },
          {
            role: "user",
            content: `Limit: ${limit}\nCustomer query: ${query || "Recommend the best products"}\nCatalog: ${JSON.stringify(catalog)}`,
          },
        ],
      }),
    });
    if (!aiRes.ok) throw new Error(`AI provider returned ${aiRes.status}`);
    const json = (await aiRes.json()) as any;
    const content = String(json?.choices?.[0]?.message?.content || "");
    const match = content.match(/\[[\s\S]*\]/);
    if (!match) throw new Error("AI response was not valid JSON");
    const parsed = JSON.parse(match[0]) as { id: string; reason?: string }[];
    const recommendations = parsed
      .map((entry) => {
        const product = products.find((p) => String(p._id) === String(entry.id));
        if (!product) return null;
        return {
          ...publicProduct(product as Record<string, any>),
          reason: entry.reason || "Recommended by PixelMart AI",
        };
      })
      .filter(Boolean)
      .slice(0, limit);
    if (!recommendations.length) throw new Error("AI returned no matching products");
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "AI recommendations generated successfully",
      data: { source: "ai", recommendations },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "AI service unavailable";
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "AI service is temporarily unavailable; showing smart matches instead",
      data: {
        source: "fallback",
        aiError: message,
        recommendations: fallbackRecommendations(
          products as Record<string, any>[],
          query || "best digital products",
          limit
        ),
      },
    });
  }
});
