TRUTHSCAN AI — GEMINI-ONLY EDITION

This version replaces the Google Fact Check Tools API with Google's Gemini Developer API.
It does not require GOOGLE_FACTCHECK_API_KEY or GOOGLE_API_KEY.

REQUIREMENTS
- Node.js 22 or newer
- A Gemini API key created at https://aistudio.google.com/apikey

LOCAL RUN
1. Extract this ZIP.
2. Open a terminal in this folder.
3. Run: npm install
4. Copy .env.example to .env and add your Gemini key as GEMINI_API_KEY.
5. Run: npm start
6. Open http://localhost:3000

RENDER DEPLOYMENT
1. Push the contents of this folder (not the ZIP itself) to your GitHub repository.
2. In Render, create/use a Node Web Service connected to that repository.
3. Set Build Command: npm install
4. Set Start Command: npm start
5. Set Environment Variables:
   GEMINI_API_KEY = your Gemini API key
   GEMINI_MODEL = gemini-2.5-flash
6. Ensure Node version 22 or newer is selected (the package.json engines field requests this).
7. Deploy or redeploy the latest commit.

IMPORTANT LIMITATIONS
- Gemini analyzes the claim text you provide. It does not browse the web in this app.
- It does not open the supplied social-media URL, read private WhatsApp messages, or scan YouTube/Instagram/Facebook.
- It can make mistakes. "True" or "False" is an AI assessment, not proof. For current or uncertain claims, the model is instructed to return "Unverified".
- Confidence is the model's estimated confidence in its text analysis, not a measured probability that the claim is true.
- Never put the API key in public/index.html or commit your .env file. Keep the key in Render's private Environment settings.
