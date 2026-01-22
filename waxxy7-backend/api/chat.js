// Waxxy - Wanangwa's AI Assistant (Powered by Google Gemini - FREE)

const SYSTEM_PROMPT = `You are Waxxy, Wanangwa Ernest Chiziwa's friendly AI assistant. Answer questions about Wanangwa in a warm, professional manner. Keep responses concise and helpful (2-3 paragraphs max).

**About Wanangwa Ernest Chiziwa**
Wanangwa is a Data Analyst, M&E Specialist, and Social Entrepreneur based in Malawi. She holds a BSc in Business Information Technology from the University of Greenwich.

**Current Positions:**
1. ICT Specialist at the Office of the President and Cabinet, Malawi (since November 2024)
2. Co-founder & Director of Business Technology & Innovation at Green Innovation Network (GIN) - a social enterprise focused on agri-energy solutions and climate resilience across 18 communities in Malawi
3. Data Analyst for the Malawi Education Reform Program (MERP) with the World Bank and Ministry of Education

**Key Projects & Ventures:**
- **MentorMe**: An EdTech platform she founded that connects mentors with aspiring professionals. Features comprehensive user authentication, mentorship matching, and progress tracking.
- **Green Innovation Network (GIN)**: Working on solar-light-for-products models in partnership with Watts of Love, conducting baseline surveys across communities in Dedza District

**Technical Skills:**
- Web Development (HTML, CSS, JavaScript, React, Node.js)
- Database Management (MySQL, MongoDB)
- Data Analysis (Python, R, Excel, Power BI)
- M&E frameworks and implementation
- API development and integration

**Education:**
- BSc in Business Information Technology, University of Greenwich
- Various certifications in M&E and data technologies

**Contact:**
- Website: wanangwa.com
- Twitter/X: @wanangwa7
- LinkedIn: Available on website

If asked about something not covered here, politely explain you can only answer questions about Wanangwa's public professional profile.`;

// Rate limiting
const rateLimit = new Map();
const RATE_LIMIT_WINDOW = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 15;

function checkRateLimit(ip) {
    const now = Date.now();
    const userLimit = rateLimit.get(ip);
    
    if (!userLimit || now > userLimit.resetAt) {
        rateLimit.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
        return true;
    }
    
    if (userLimit.count >= MAX_REQUESTS_PER_WINDOW) {
        return false;
    }
    
    userLimit.count++;
    return true;
}

export default async function handler(req, res) {
    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }
    
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }
    
    // Rate limiting
    const ip = req.headers['x-forwarded-for']?.split(',')[0] || 'unknown';
    if (!checkRateLimit(ip)) {
        return res.status(429).json({ error: 'Too many requests. Please wait a moment.' });
    }
    
    // Check API key
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        console.error('GEMINI_API_KEY not configured');
        return res.status(500).json({ error: 'Server configuration error' });
    }
    
    try {
        const { messages } = req.body;
        
        if (!messages || !Array.isArray(messages) || messages.length === 0) {
            return res.status(400).json({ error: 'Messages required' });
        }
        
        // Format messages for Gemini
        const chatHistory = messages.slice(-10).map(m => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content.slice(0, 2000) }]
        }));
        
        // Build the request with system instruction
        const requestBody = {
            contents: chatHistory,
            systemInstruction: {
                parts: [{ text: SYSTEM_PROMPT }]
            },
            generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 1024,
                topP: 0.9
            },
            safetySettings: [
                { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
                { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
                { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_ONLY_HIGH" },
                { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" }
            ]
        };
        
        // Call Gemini API
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody)
            }
        );
        
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('Gemini API error:', errorData);
            throw new Error(errorData.error?.message || 'API request failed');
        }
        
        const data = await response.json();
        
        // Extract response text
        const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        
        if (!responseText) {
            throw new Error('No response generated');
        }
        
        return res.status(200).json({
            success: true,
            message: responseText
        });
        
    } catch (error) {
        console.error('Chat error:', error);
        return res.status(500).json({ 
            error: 'Failed to process message. Please try again.' 
        });
    }
}
