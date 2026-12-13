const fs = require('fs');
const path = require('path');

const API_KEY = process.env.GEMINI_API_KEY;
const CUSTOM_ROBOT = (process.env.CUSTOM_ROBOT || '').trim(); // 👈 이 줄 추가
const DATA_FILE = path.join(__dirname, '..', 'daily_robots.json');

// 한국 시간(KST) 기준 오늘 날짜 (YYYY-MM-DD)
function getTodayKST() {
    const now = new Date();
    const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
    return kst.toISOString().split('T')[0];
}

// 기존 daily_robots.json 불러오기
function loadExistingRobots() {
    if (!fs.existsSync(DATA_FILE)) return [];
    try {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

// 공식 홈페이지에서 대표 이미지(og:image) 추출 + 링크 생존 확인
// 공식 홈페이지에서 대표 이미지 추출 (메타 태그 -> 본문 <img> 순으로 탐색)
async function fetchOgImage(url) {
    if (!url || !/^https?:\/\//i.test(url)) return '';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
        const res = await fetch(url, {
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9'
            },
            redirect: 'follow'
        });
        if (!res.ok) return '';
        const html = await res.text();
        const baseUrl = res.url || url;

        const normalizeUrl = (raw) => {
            if (!raw) return '';
            let img = raw.trim().replace(/&amp;/g, '&');
            if (!img || img.includes('\uFFFD') || img.startsWith('data:')) return '';
            if (img.startsWith('//')) img = 'https:' + img;
            try {
                return /^https?:\/\//i.test(img) ? img : new URL(img, baseUrl).href;
            } catch {
                return '';
            }
        };

        // 1순위: og:image / twitter:image / image_src 메타 태그
        const metaPatterns = [
            /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
            /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
            /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
            /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
            /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i
        ];

        for (const regex of metaPatterns) {
            const match = html.match(regex);
            if (match) {
                const candidate = normalizeUrl(match[1]);
                if (candidate) return candidate;
            }
        }

        // 2순위: 본문 <img> 태그 중 로고/아이콘/SVG를 제외한 첫 번째 사진
        const imgMatches = html.matchAll(/<img[^>]+(?:src|data-src)=["']([^"']+)["'][^>]*>/gi);
        for (const m of imgMatches) {
            const candidate = normalizeUrl(m[1]);
            if (!candidate) continue;
            if (/\.svg(\?|$)|logo|icon|favicon|sprite|badge|avatar|pixel|blank|1x1/i.test(candidate)) continue;
            if (/\.(jpg|jpeg|png|webp)(\?|$)/i.test(candidate)) {
                return candidate;
            }
        }

        return '';
    } catch {
        return '';
    } finally {
        clearTimeout(timer);
    }
}

// Gemini API 호출 (Google 검색 연동)
async function discoverRobotWithAI(existingList) {
    if (!API_KEY) {
        throw new Error('GEMINI_API_KEY 환경 변수가 설정되지 않았습니다.');
    }

    const usedModels = existingList.map(r => `${r.model} (${r.company})`).join(', ') || 'None';

    const prompt = CUSTOM_ROBOT
        ? `
You are a robotics curator for LearnRobot.com ("Meet the Robots" daily feature).
Use Google Search to research this specific robot requested by the editor: "${CUSTOM_ROBOT}"

Strict Rules:
1. NO military, defense, weaponized, or lethal robots.
2. Pick the most fitting category from:
   "industrial", "service", "home", "logistics", "wearable", "mobility", "marine", "medical", "farm".
3. Write in clear, engaging English for general readers (avoid all-caps styling).
4. Provide the real official company/product website URL (must be a live, working URL).

Return ONLY a valid JSON object (no markdown fences, no extra commentary) with these exact keys:
{
  "model": "Robot model name (concise, e.g., Spot, Moxi, LaserWeeder)",
  "category": "one of: industrial, service, home, logistics, wearable, mobility, marine, medical, farm",
  "company": "Company name",
  "country": "2-letter ISO lowercase country code (e.g., us, kr, jp, de, fr, ch, cn, gb)",
  "url": "https://official-website-url",
  "description": "2 to 3 clear sentences explaining what this robot does and where it works.",
  "extraDesc": "1 to 2 sentences on a notable technical feature or real-world impact.",
  "whatItDoes": "1 short, punchy sentence (under 15 words) on what this robot does.",
  "whereItWorks": "Short phrase on where it operates (e.g., Hospitals, hallways, and elevators).",
  "keyFeature": "1 short, punchy sentence (under 15 words) on its standout tech feature."
}
`.trim()
        : `
You are a robotics curator for LearnRobot.com ("Meet the Robots" daily feature).
Use Google Search to find ONE real, interesting, non-humanoid robot that exists in the real world today.

Strict Rules:
1. NO military, defense, weaponized, or lethal robots.
2. NO humanoid robots. Pick from these categories only:
   "industrial", "service", "home", "logistics", "wearable", "mobility", "marine", "medical", "farm".
3. Do NOT repeat any of these already featured robots: [${usedModels}].
4. Write in clear, engaging English for general readers (avoid all-caps styling).
5. Provide the real official company/product website URL (must be a live, working URL).

Return ONLY a valid JSON object (no markdown fences, no extra commentary) with these exact keys:
{
  "model": "Robot model name (concise, e.g., Spot, Moxi, LaserWeeder)",
  "category": "one of: industrial, service, home, logistics, wearable, mobility, marine, medical, farm",
  "company": "Company name",
  "country": "2-letter ISO lowercase country code (e.g., us, kr, jp, de, fr, ch, cn, gb)",
  "url": "https://official-website-url",
  "description": "2 to 3 clear sentences explaining what this robot does and where it works.",
  "extraDesc": "1 to 2 sentences on a notable technical feature or real-world impact.",
  "whatItDoes": "1 short, punchy sentence (under 15 words) on what this robot does.",
  "whereItWorks": "Short phrase on where it operates (e.g., Hospitals, hallways, and elevators).",
  "keyFeature": "1 short, punchy sentence (under 15 words) on its standout tech feature."
}
`.trim();

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${API_KEY}`;

    const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            //tools: [{ google_search: {} }],
            generationConfig: {
                temperature: 0.9
            }
        })
    });

    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Gemini API 오류 (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts
        ?.map(p => p.text || '')
        .join('')
        .trim();

    if (!rawText) {
        throw new Error('AI 응답이 비어 있습니다.');
    }

    // JSON 부분만 안전하게 추출
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
        throw new Error('AI 응답에서 JSON을 찾을 수 없습니다:\n' + rawText);
    }

    return JSON.parse(jsonMatch[0]);
}

async function main() {
    const today = getTodayKST();
    const robots = loadExistingRobots();

    if (!CUSTOM_ROBOT && robots.some(r => r.date === today)) {
        console.log(`✅ 오늘(${today})의 로봇이 이미 등록되어 있어 건너뜁니다.`);
        return;
    }

    console.log(
        CUSTOM_ROBOT
            ? `🔍 직접 지정한 로봇("${CUSTOM_ROBOT}") 정보를 AI가 검색 중...`
            : `🔍 ${today} 오늘의 로봇을 AI가 검색 중...`
    );
    const newRobot = await discoverRobotWithAI(robots);

    console.log(`🤖 발굴 완료: ${newRobot.model} (${newRobot.company})`);
    console.log(`🌐 공식 사이트 이미지 확인 중: ${newRobot.url}`);
    const image = await fetchOgImage(newRobot.url);

    const entry = {
        date: today,
        model: newRobot.model || 'Unknown Robot',
        category: (newRobot.category || 'service').toLowerCase(),
        company: newRobot.company || 'Unknown Company',
        country: (newRobot.country || '').toLowerCase(),
        url: newRobot.url || '#',
        description: newRobot.description || '',
        extraDesc: newRobot.extraDesc || '',
        whatItDoes: newRobot.whatItDoes || '',
        whereItWorks: newRobot.whereItWorks || '',
        keyFeature: newRobot.keyFeature || '',
        image: image || ''
    };

    // 최신 로봇이 맨 앞에 오도록 추가
    robots.unshift(entry);
    fs.writeFileSync(DATA_FILE, JSON.stringify(robots, null, 2) + '\n', 'utf8');
    console.log(`✅ daily_robots.json 저장 완료! (이미지 확보: ${image ? 'O' : 'X'})`);
}

main().catch(err => {
    console.error('❌ 실행 실패:', err);
    process.exit(1);
});
