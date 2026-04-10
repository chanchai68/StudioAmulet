import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import { removeBackground } from '@imgly/background-removal-node';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app  = express();
const PORT = 3000;

// ── Gemini AI (Nano Banana 2) ──
const GEMINI_KEY = process.env.GEMINI_API_KEY;
let genAI = null;
if (GEMINI_KEY && GEMINI_KEY !== 'your_gemini_api_key_here') {
    genAI = new GoogleGenerativeAI(GEMINI_KEY);
    console.log('  🤖 Gemini AI (Nano Banana 2) พร้อมใช้งาน');
} else {
    console.log('  ⚠️  ยังไม่ได้ตั้งค่า GEMINI_API_KEY (ฟีเจอร์ AI Enhance จะยังไม่ทำงาน)');
}

// รับไฟล์สูงสุด 20MB
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 20 * 1024 * 1024 }
});

// Serve static files — no cache (ให้ browser โหลดใหม่ทุกครั้ง)
app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.set('Pragma', 'no-cache');
    next();
});
app.use(express.static(__dirname));

// ── API: ลบพื้นหลัง ──
app.post('/api/remove-bg', upload.single('image'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'ไม่พบไฟล์รูปภาพ' });
    try {
        console.log(`🪬 ลบพื้นหลัง: ${req.file.originalname} (${(req.file.size/1024).toFixed(0)} KB)`);
        const blob   = new Blob([req.file.buffer], { type: req.file.mimetype });
        const result = await removeBackground(blob);
        const buffer = Buffer.from(await result.arrayBuffer());
        console.log(`✅ เสร็จ: ${(buffer.length/1024).toFixed(0)} KB`);
        res.setHeader('Content-Type', 'image/png');
        res.send(buffer);
    } catch (err) {
        console.error('❌ remove-bg error:', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ── API: AI Smart Enhance (Nano Banana 2 / Gemini) ──
app.post('/api/ai-enhance', upload.single('image'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'ไม่พบไฟล์รูปภาพ' });

    if (!genAI) {
        return res.status(503).json({
            error: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY\nรับ key ฟรีได้ที่ https://aistudio.google.com/apikey\nแล้วใส่ใน .env'
        });
    }

    const preset  = req.body.preset  || 'enhance';
    const custom  = req.body.custom  || '';

    // Prompt ตาม preset
    const prompts = {
        enhance:  'Professionally enhance this Thai Buddhist amulet photo. Increase sharpness, clarity and fine detail. Boost contrast slightly. Make it look like professional macro product photography. Keep the exact same composition and colors.',
        light:    'Add professional 3-point studio lighting to this Thai amulet. Soft key light from upper-left, fill light from right, rim light from behind. Bring out the metallic texture and relief details. Keep transparent background.',
        color:    'Auto color-grade this Thai amulet photo. Correct white balance, boost warmth of gold and copper tones, increase micro-contrast and texture detail. Make the patina and aged metal look authentic and beautiful.',
        upscale:  'Upscale and enhance this Thai Buddhist amulet to maximum quality. Reconstruct fine engraved details, sharpen edges, reduce noise while preserving texture. Output as high-fidelity product photo.',
        dramatic: 'Create a dramatic, cinematic version of this Thai amulet photo. Dark vignette around edges, strong directional lighting that highlights the raised relief. Make it look mysterious and sacred. Keep the amulet in the center.',
        custom:   custom || 'Enhance this Thai amulet photo professionally.',
    };

    const prompt = prompts[preset] || prompts.enhance;

    try {
        console.log(`🤖 AI Enhance (${preset}): ${req.file.originalname}`);

        const model = genAI.getGenerativeModel({
            model: 'gemini-2.0-flash-exp',
            generationConfig: { responseModalities: ['Text', 'Image'] }
        });

        const b64 = req.file.buffer.toString('base64');

        const result = await model.generateContent([
            { inlineData: { data: b64, mimeType: req.file.mimetype } },
            prompt
        ]);

        const parts = result.response?.candidates?.[0]?.content?.parts ?? [];
        for (const part of parts) {
            if (part.inlineData?.mimeType?.startsWith('image/')) {
                const buf = Buffer.from(part.inlineData.data, 'base64');
                console.log(`✅ AI Enhance เสร็จ: ${(buf.length/1024).toFixed(0)} KB`);
                res.setHeader('Content-Type', part.inlineData.mimeType);
                return res.send(buf);
            }
        }

        res.status(500).json({ error: 'Gemini ไม่ได้ส่งรูปกลับมา — ลองใหม่อีกครั้ง' });

    } catch (err) {
        console.error('❌ Gemini error:', err.message);
        if (err.message?.includes('API_KEY_INVALID') || err.message?.includes('401'))
            return res.status(401).json({ error: 'API Key ไม่ถูกต้อง กรุณาตรวจสอบใน .env' });
        if (err.message?.includes('QUOTA') || err.message?.includes('429'))
            return res.status(429).json({ error: 'เกินโควต้า กรุณารอสักครู่แล้วลองใหม่' });
        if (err.message?.includes('not found') || err.message?.includes('404'))
            return res.status(404).json({ error: 'ไม่พบ model — อาจต้องอัพเดท API version' });
        res.status(500).json({ error: err.message });
    }
});

app.listen(PORT, () => {
    console.log('');
    console.log('  ✦ Studio Amulet AI');
    console.log(`  🌐 http://localhost:${PORT}`);
    console.log('');
});
