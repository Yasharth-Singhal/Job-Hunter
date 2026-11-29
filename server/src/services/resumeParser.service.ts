import axios from 'axios';
import { ResumeProfile } from '../types.js';

export interface ParsedResumeData {
  name: string;
  email: string;
  phone: string;
  collegeName: string;
  degree: string;
  location: string;
  experienceLevel: 'Entry / Fresher' | 'Junior (1-2 yrs)' | 'Mid-level (3-5 yrs)' | 'Senior';
  coreSkills: string[];
  targetRoles: string[];
  resumeSummary: string;
}

export class ResumeParserService {
  public static async parseWithGemini(resumeText: string): Promise<ParsedResumeData | null> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === '') return null;

    const truncated = resumeText.slice(0, 6000);
    const prompt = `You are an expert technical ATS resume parser. Extract structured candidate details from this resume text.

CRITICAL INSTRUCTIONS:
1. ONLY extract skills that are EXPLICITLY mentioned in the text. DO NOT assume, hallucinate, or add unrelated skills (e.g. if the candidate studied VLSI, Mechanical, or Machine Learning, DO NOT add React, Next.js, or TypeScript unless explicitly written in the resume).
2. Infer targetRoles STRICTLY aligned with the candidate's actual degree, specialization, and projects.
3. Extract accurate candidate Name, Email, Phone number, College/University, and Degree/Branch.
4. Set experienceLevel as one of: "Entry / Fresher", "Junior (1-2 yrs)", "Mid-level (3-5 yrs)", or "Senior".

Resume Text:
---
${truncated}
---

Return ONLY a valid JSON object matching this exact schema:
{
  "name": "Full Name",
  "email": "Email address or empty string",
  "phone": "Phone number or empty string",
  "collegeName": "College or University name",
  "degree": "Degree and branch (e.g. M.Tech VLSI / B.Tech CSE / MCA / etc.)",
  "location": "City, State or India / Remote",
  "experienceLevel": "Entry / Fresher",
  "coreSkills": ["skill1", "skill2"],
  "targetRoles": ["role1", "role2"],
  "resumeSummary": "2-sentence executive summary of the candidate's actual background"
}`;

    const models = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-pro-latest'];

    for (const model of models) {
      try {
        const res = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1
            }
          },
          { timeout: 15000 }
        );

        const rawJson = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawJson) {
          const parsed = JSON.parse(rawJson);
          return {
            name: parsed.name?.trim() || 'Candidate',
            email: parsed.email?.trim() || '',
            phone: parsed.phone?.trim() || '',
            collegeName: parsed.collegeName?.trim() || '',
            degree: parsed.degree?.trim() || '',
            location: parsed.location?.trim() || 'India / Remote',
            experienceLevel: ['Entry / Fresher', 'Junior (1-2 yrs)', 'Mid-level (3-5 yrs)', 'Senior'].includes(parsed.experienceLevel)
              ? parsed.experienceLevel
              : 'Entry / Fresher',
            coreSkills: Array.isArray(parsed.coreSkills) ? parsed.coreSkills.filter((s: any) => typeof s === 'string' && s.length > 1) : [],
            targetRoles: Array.isArray(parsed.targetRoles) && parsed.targetRoles.length > 0 ? parsed.targetRoles : ['Software Engineer'],
            resumeSummary: parsed.resumeSummary?.trim() || ''
          };
        }
      } catch (err: any) {
        console.warn(`[ResumeParser] Model ${model} attempt error:`, err.message);
      }
    }

    return null;
  }

  public static parseRuleBased(text: string): ParsedResumeData {
    const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const email = emailMatch ? emailMatch[0] : '';

    const phoneMatch = text.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\+?91[\s-]?\d{10}/);
    const phone = phoneMatch ? phoneMatch[0] : '';

    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    let name = 'Candidate';
    if (lines.length > 0 && lines[0].length < 40 && !lines[0].toLowerCase().includes('resume') && !lines[0].toLowerCase().includes('curriculum')) {
      name = lines[0].replace(/[#*]/g, '').trim();
    }

    let location = 'India / Remote';
    const lower = text.toLowerCase();
    if (lower.includes('noida') || lower.includes('delhi') || lower.includes('gurgaon') || lower.includes('ncr')) {
      location = 'Noida / Delhi-NCR, India';
    } else if (lower.includes('bengaluru') || lower.includes('bangalore')) {
      location = 'Bengaluru, India';
    } else if (lower.includes('hyderabad')) {
      location = 'Hyderabad, India';
    } else if (lower.includes('pune')) {
      location = 'Pune, India';
    } else if (lower.includes('mumbai')) {
      location = 'Mumbai, India';
    }

    const KNOWN_SKILLS = [
      'Python', 'Java', 'C++', 'JavaScript', 'TypeScript', 'SQL', 'R', 'MATLAB', 'Go', 'Rust', 'HTML', 'CSS',
      'Machine Learning', 'Deep Learning', 'TensorFlow', 'PyTorch', 'Scikit-Learn', 'Keras', 'NLP', 'Computer Vision',
      'Pandas', 'NumPy', 'Data Analysis', 'Data Engineering', 'Big Data', 'Hadoop', 'Spark', 'Generative AI',
      'Embedded Systems', 'VLSI', 'Verilog', 'VHDL', 'Microcontrollers', 'Arduino', 'Raspberry Pi', 'FPGA',
      'IoT', 'Signal Processing', 'Circuit Design', 'Robotics',
      'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Linux', 'Git', 'GitHub', 'REST APIs', 'GraphQL',
      'Node.js', 'Express', 'FastAPI', 'Django', 'Flask', 'Spring Boot', 'PostgreSQL', 'MongoDB', 'MySQL', 'Redis',
      'React', 'Next.js', 'Vue.js', 'Angular', 'Tailwind CSS', 'Redux'
    ];

    const detectedSkills = new Set<string>();
    for (const skill of KNOWN_SKILLS) {
      const escaped = skill.replace(/([+*?^$.()|[\]\\])/g, '\\$1');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      if (regex.test(text)) {
        detectedSkills.add(skill);
      }
    }

    let expLevel: 'Entry / Fresher' | 'Junior (1-2 yrs)' | 'Mid-level (3-5 yrs)' | 'Senior' = 'Entry / Fresher';
    if (lower.includes('senior') || lower.includes('lead') || lower.includes('5+ years') || lower.includes('6+ years')) {
      expLevel = 'Senior';
    } else if (lower.includes('3 years') || lower.includes('4 years') || lower.includes('mid-level')) {
      expLevel = 'Mid-level (3-5 yrs)';
    } else if (lower.includes('1 year') || lower.includes('2 years') || lower.includes('junior')) {
      expLevel = 'Junior (1-2 yrs)';
    }

    const skillList = Array.from(detectedSkills);
    const deducedRoles: string[] = [];
    if (skillList.some(s => ['Embedded Systems', 'VLSI', 'Verilog', 'VHDL', 'Microcontrollers', 'FPGA', 'IoT'].includes(s))) {
      deducedRoles.push('Embedded Systems Engineer', 'VLSI Design Engineer', 'Hardware / Firmware Engineer');
    }
    if (skillList.some(s => ['Machine Learning', 'Deep Learning', 'TensorFlow', 'PyTorch', 'Data Analysis', 'NLP'].includes(s))) {
      deducedRoles.push('AI / Machine Learning Engineer', 'Data Scientist', 'Data Analyst');
    }
    if (skillList.some(s => ['React', 'Next.js', 'Vue.js', 'Angular', 'Tailwind CSS'].includes(s))) {
      deducedRoles.push('Frontend Developer', 'Full Stack Developer');
    }
    if (skillList.some(s => ['Node.js', 'FastAPI', 'Django', 'Spring Boot', 'Express', 'PostgreSQL', 'MongoDB', 'Docker'].includes(s))) {
      deducedRoles.push('Backend Engineer', 'Software Engineer');
    }
    if (deducedRoles.length === 0) {
      deducedRoles.push('Software Engineer', 'Graduate Engineering Trainee');
    }

    return {
      name,
      email,
      phone,
      collegeName: '',
      degree: '',
      location,
      experienceLevel: expLevel,
      coreSkills: skillList,
      targetRoles: Array.from(new Set(deducedRoles)),
      resumeSummary: text.substring(0, 250).replace(/[\r\n]+/g, ' ') + '...'
    };
  }
}
