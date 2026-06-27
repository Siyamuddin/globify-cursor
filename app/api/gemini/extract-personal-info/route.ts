import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/gemini/extract-personal-info
 * 대화 transcript에서 개인정보 추출
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { transcript } = body;

    if (!transcript) {
      return NextResponse.json(
        { error: 'Transcript is required' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY;
    
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY or GOOGLE_AI_API_KEY not configured' },
        { status: 500 }
      );
    }

    // Gemini API로 개인정보 추출
    const extractPrompt = `Extract personal information from the following conversation transcript. Return ONLY a valid JSON object with the following structure. If information is not mentioned, use null.

{
  "name": "first name or null",
  "age_range": "age range like '20s', '30s', '40s' or null",
  "gender": "male, female, other, or null",
  "location": "country or region, not exact address, or null",
  "skin_type": "oily, dry, combination, sensitive, normal, or null",
  "skin_concerns": ["acne", "wrinkles", "dryness", "dark spots", etc.] or null
}

Conversation transcript:
${transcript}

Return ONLY the JSON object, no other text.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [{ text: extractPrompt }],
          }],
          generationConfig: {
            temperature: 0.1, // 낮은 temperature로 정확한 추출
            maxOutputTokens: 200,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json(
        { error: `Gemini API failed: ${errorText}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    
    let personalInfo: any = {};
    try {
      personalInfo = JSON.parse(responseText);
    } catch (e) {
      // JSON 파싱 실패 시 빈 객체 반환
      personalInfo = {};
    }

    return NextResponse.json({
      personal_info: personalInfo,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Server error occurred' },
      { status: 500 }
    );
  }
}

