import { Router, Request } from 'express';
import axios from 'axios';
import mongoose from 'mongoose';
import { AuthService } from '../services/auth.service.js';
import { StoreService } from '../services/store.service.js';
import { InterviewSessionModel } from '../db/models/InterviewSession.model.js';
import { UserAccount, Job, ResumeProfile } from '../types.js';

export const interviewRouter = Router();

function getReqUser(req: Request): UserAccount | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  return AuthService.verifyToken(token);
}

// 1. Dynamic Question Generation for Specific Job & Candidate
interviewRouter.post('/generate-questions', async (req, res) => {
  try {
    const user = getReqUser(req);
    const { job, profile } = req.body;

    const company = job?.company || 'Leading Enterprise';
    const roleTitle = job?.title || 'Professional Role';
    const candidateName = profile?.name || user?.name || 'Candidate';
    const skills = (profile?.coreSkills || []).slice(0, 6).join(', ') || 'Relevant Core Skills';
    const experienceLevel = profile?.experienceLevel || 'Entry / Fresher';
    const targetRoles = (profile?.targetRoles || []).join(', ') || roleTitle;

    const apiKey = process.env.GEMINI_API_KEY;

    let generatedQuestions = null;

    if (apiKey) {
      const prompt = `You are an elite Executive Hiring Committee Lead conducting a rigorous, professional job interview.
Generate 5 realistic, highly customized interview questions for:
Candidate: ${candidateName}
Experience: ${experienceLevel}
Core Skills: ${skills}
Target Career Track: ${targetRoles}

Target Role: ${roleTitle} at ${company}
Job Requirements/Context: ${(job?.requirements || []).join('; ') || job?.descriptionSnippet || ''}

REQUIREMENTS:
1. Tailor the questions strictly to ${company}'s domain and the ${roleTitle} position. (If this is an MBA/Operations/Brand role, ask realistic business cases, supply chain metrics, brand strategy, or leadership. If this is Software/Engineering, ask real system design, edge cases, and architectures. If Electronics/Hardware, ask circuit/RTL/validation concepts).
2. Q1: Direct Domain Competency Question
3. Q2: Realistic High-Stakes Problem Solving / Incident / Case Scenario
4. Q3: Behavioral (STAR Method) Question aligned with company values
5. Q4: Process Optimization or Trade-Off Decision Making
6. Q5: Strategic Thinking / Future Vision Question

Return ONLY a JSON array with 5 objects matching this schema:
[
  {
    "id": "q1",
    "type": "Domain Technical / Core",
    "question": "Clear, professional question text spoken directly to candidate",
    "evaluatorLooksFor": "What the evaluator assesses (keywords, methodology, depth)",
    "sampleAnswerKey": "2-sentence model answer key"
  }
]`;

      const models = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash-lite'];
      for (const m of models) {
        try {
          const apiRes = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`,
            {
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
            },
            { timeout: 12000 }
          );

          const rawText = apiRes.data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (rawText) {
            const parsed = JSON.parse(rawText);
            if (Array.isArray(parsed) && parsed.length >= 3) {
              generatedQuestions = parsed;
              break;
            }
          }
        } catch (e: any) {
          console.warn(`[InterviewRoutes] Model ${m} question gen failed:`, e.message);
        }
      }
    }

    // Dynamic smart fallback if API key quota exceeded
    if (!generatedQuestions || generatedQuestions.length === 0) {
      const isTech = /software|developer|engineer|full stack|frontend|backend/i.test(roleTitle);
      const isBiz = /operations|management|brand|marketing|business|analyst/i.test(roleTitle) || /mba/i.test(targetRoles);

      if (isBiz) {
        generatedQuestions = [
          {
            id: 'q1',
            type: 'Operations & Strategy',
            question: `In the context of ${company}'s operations, how would you structure a 30-day plan to identify and resolve workflow bottlenecks?`,
            evaluatorLooksFor: 'Data-driven root cause analysis, stakeholder alignment, and measurable KPI benchmarks.',
            sampleAnswerKey: 'I prioritize mapping value-stream bottlenecks using metrics like cycle time and defect rates, align with team leads, and implement quick-win SOP improvements.'
          },
          {
            id: 'q2',
            type: 'Business Problem Solving',
            question: `Imagine customer churn or delivery fulfillment SLA delays spiked by 18% last month. Walk me through your step-by-step diagnostic process.`,
            evaluatorLooksFor: 'Segmenting data by region/cohort, cross-functional collaboration, and corrective action plans.',
            sampleAnswerKey: 'I isolate root drivers by cohort segmentation, investigate supply chain vendor handoffs, and execute a mitigation plan with daily operational standups.'
          },
          {
            id: 'q3',
            type: 'Behavioral (STAR)',
            question: `Tell me about a time you had to lead a project or initiative with ambiguous requirements and competing deadlines.`,
            evaluatorLooksFor: 'STAR framework: situation, proactive prioritization, transparent communication, and tangible business impact.',
            sampleAnswerKey: 'I scoped the minimum viable deliverables, held a cross-team alignment sync, and delivered the critical deliverables 3 days ahead of schedule.'
          },
          {
            id: 'q4',
            type: 'Brand & Market Position',
            question: `How do you measure campaign effectiveness or customer acquisition ROI, balancing short-term sales with long-term brand equity?`,
            evaluatorLooksFor: 'Understanding CAC, LTV, brand perception metrics, and attribution models.',
            sampleAnswerKey: 'I balance blended CAC and direct ROAS with organic brand sentiment and repeat purchase cohorts to sustain healthy unit economics.'
          },
          {
            id: 'q5',
            type: 'Leadership & Adaptability',
            question: `Why ${company}, and what unique perspective will you bring to this ${roleTitle} team?`,
            evaluatorLooksFor: 'Authentic passion for company mission, alignment with candidate career goals, and proactive ownership.',
            sampleAnswerKey: 'I bring a disciplined operational mindset combined with deep empathy for customer experience, aligning with your high-execution culture.'
          }
        ];
      } else {
        generatedQuestions = [
          {
            id: 'q1',
            type: 'Core Architecture',
            question: `How do you design scalable, fault-tolerant services for ${roleTitle} at ${company}, ensuring low latency and high availability?`,
            evaluatorLooksFor: 'Distributed systems trade-offs, caching (Redis), asynchronous queues, and database indexing.',
            sampleAnswerKey: 'I decouple synchronous paths using message queues, apply cache-aside with strict invalidation TTLs, and ensure idempotent operations.'
          },
          {
            id: 'q2',
            type: 'Live Incident Debugging',
            question: `A production service suddenly experiences a 5x latency spike with error rates rising. Walk me through your triage protocol.`,
            evaluatorLooksFor: 'Checking telemetry metrics (p99 latency, CPU, DB connection pools), rollback strategy, and post-mortem hygiene.',
            sampleAnswerKey: 'I check error logs and telemetry dashboards to pinpoint the failing dependency, trigger an immediate rollback or traffic shed, and preserve logs for root cause analysis.'
          },
          {
            id: 'q3',
            type: 'Behavioral (STAR)',
            question: `Describe a significant technical disagreement you had with a teammate or lead. How did you resolve it constructively?`,
            evaluatorLooksFor: 'Ego-free technical reasoning, data/benchmarks over opinions, and commitment to the final decision.',
            sampleAnswerKey: 'Rather than debating assumptions, I built an isolated proof-of-concept benchmark measuring throughput, which objectively guided our architectural decision.'
          },
          {
            id: 'q4',
            type: 'System Reliability & Testing',
            question: `What is your philosophy on automated testing, CI/CD pipelines, and maintaining code health under rapid shipping deadlines?`,
            evaluatorLooksFor: 'Unit vs integration test balance, automated regression gates, and managing technical debt.',
            sampleAnswerKey: 'I establish strict end-to-end integration tests for critical user flows while keeping unit tests fast and maintainable within pre-commit CI hooks.'
          },
          {
            id: 'q5',
            type: 'Mission & Culture',
            question: `What excites you about engineering challenges at ${company}, and how does this role fit into your technical roadmap?`,
            evaluatorLooksFor: 'Genuine understanding of company products, curiosity for modern technology, and long-term ambition.',
            sampleAnswerKey: 'I admire your engineering scale and open-source contributions, and I want to push boundary-level performance on high-scale systems.'
          }
        ];
      }
    }

    res.json({
      success: true,
      company,
      roleTitle,
      candidateName,
      interviewId: `int_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      questions: generatedQuestions
    });
  } catch (err: any) {
    console.error('[InterviewRoutes] Error generating questions:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Live AI Evaluation of Candidate's Verbal Response
interviewRouter.post('/evaluate-response', async (req, res) => {
  try {
    const { question, candidateAnswer, jobTitle, company, evaluatorCriteria } = req.body;

    if (!candidateAnswer || candidateAnswer.trim().length < 5) {
      return res.json({
        success: true,
        score: 40,
        feedback: 'Response was too brief to evaluate thoroughly. Try speaking for at least 45-60 seconds with concrete examples.',
        strengths: ['Attempted the question'],
        improvements: ['Elaborate with specific methodologies, metrics, and past project examples.'],
        recommendation: 'Needs More Depth'
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      const prompt = `You are a Principal Hiring Interviewer at ${company || 'Top Tier Firm'}.
Evaluate this candidate's verbal interview answer for the role of ${jobTitle || 'Target Position'}.

Interview Question: "${question}"
Evaluator Criteria: "${evaluatorCriteria || 'Domain depth and structured reasoning'}"
Candidate's Spoken Answer (Transcribed verbatim): "${candidateAnswer}"

Analyze the candidate's answer and return ONLY valid JSON:
{
  "score": 85,
  "feedback": "2-sentence executive critique summarizing response quality and depth",
  "strengths": ["Strong point 1", "Strong point 2"],
  "improvements": ["Area for refinement 1"],
  "starBreakdown": {
    "situationPresent": true,
    "actionSpecific": true,
    "resultQuantified": false
  },
  "recommendation": "Strong Hire | Hire | Leaning Hire | Re-evaluate"
}`;

      try {
        const geminiRes = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${apiKey}`,
          {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
          },
          { timeout: 9000 }
        );

        const rawJson = geminiRes.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawJson) {
          const evalData = JSON.parse(rawJson);
          return res.json({ success: true, ...evalData });
        }
      } catch (e: any) {
        console.warn('[InterviewRoutes] Gemini eval fallback:', e.message);
      }
    }

    // Heuristic rule-based fallback
    const words = candidateAnswer.trim().split(/\s+/).length;
    let fallbackScore = 65;
    const strengths: string[] = [];
    const improvements: string[] = [];

    if (words > 40) {
      fallbackScore += 15;
      strengths.push('Good verbal fluency and thorough response length');
    } else {
      improvements.push('Expand response with more technical/business context');
    }

    if (/because|for example|specifically|implemented|led|optimized|achieved/i.test(candidateAnswer)) {
      fallbackScore += 10;
      strengths.push('Used structured justification and action-oriented vocabulary');
    } else {
      improvements.push('Use the STAR structure (Situation, Task, Action, Result) to anchor your response.');
    }

    res.json({
      success: true,
      score: Math.min(95, fallbackScore),
      feedback: `Strong communication with ${words} words spoken. Solid alignment with the ${jobTitle || 'target'} role.`,
      strengths: strengths.length > 0 ? strengths : ['Clear voice delivery'],
      improvements: improvements.length > 0 ? improvements : ['Mention specific quantitative metrics (e.g. latency reduced by 30%, sales increased by 20%).'],
      recommendation: fallbackScore >= 80 ? 'Hire' : 'Leaning Hire'
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Conversational AI Follow-Up Probe based on candidate's previous answer
interviewRouter.post('/follow-up', async (req, res) => {
  try {
    const { question, candidateAnswer, jobTitle, company } = req.body;
    const apiKey = process.env.GEMINI_API_KEY;

    let followUpQuestion = `You raised an interesting point. How would you handle edge cases or measure the real-world ROI of that approach at ${company || 'this company'}?`;

    if (apiKey && candidateAnswer && candidateAnswer.trim().length > 10) {
      const prompt = `You are a live Senior Hiring Interviewer at ${company || 'a leading company'} interviewing for ${jobTitle || 'this role'}.
Previous Question: "${question}"
Candidate's Answer: "${candidateAnswer}"

Generate ONE sharp, realistic conversational follow-up question (1-2 sentences max) that probes deeper into a specific claim, trade-off, or gap in the candidate's answer. Return ONLY JSON:
{ "followUp": "..." }`;

      try {
        const geminiRes = await axios.post(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${apiKey}`,
          {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.3 }
          },
          { timeout: 8000 }
        );
        const rawJson = geminiRes.data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawJson) {
          const parsed = JSON.parse(rawJson);
          if (parsed.followUp) followUpQuestion = parsed.followUp;
        }
      } catch (e: any) {
        console.warn('[InterviewRoutes] Follow-up gen fallback:', e.message);
      }
    }

    res.json({ success: true, followUp: followUpQuestion });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Persist Completed Proctored Interview Session to MongoDB
interviewRouter.post('/save-session', async (req, res) => {
  try {
    const user = getReqUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Authentication required to save session' });
    }

    const { jobId, jobTitle, company, candidateName, avgScore, trustScore, proctorLogs, qaResults } = req.body;
    if (mongoose.connection.readyState === 1) {
      const doc = await InterviewSessionModel.create({
        userId: user.id,
        ownerEmail: user.email.toLowerCase(),
        candidateName: candidateName || user.name,
        jobId: jobId || '',
        jobTitle: jobTitle || 'Target Role',
        company: company || 'Company',
        avgScore: Number(avgScore) || 0,
        trustScore: Number(trustScore) || 100,
        proctorLogs: Array.isArray(proctorLogs) ? proctorLogs : [],
        qaResults: Array.isArray(qaResults) ? qaResults : []
      });
      return res.json({ success: true, session: doc });
    }

    res.json({ success: true, session: null, message: 'MongoDB offline; session recorded locally.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5. Fetch Candidate's Past Proctored Interview Sessions
interviewRouter.get('/history', async (req, res) => {
  try {
    const user = getReqUser(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Authentication required' });
    }

    if (mongoose.connection.readyState === 1) {
      const sessions = await InterviewSessionModel.find({
        ownerEmail: user.email.toLowerCase()
      })
        .sort({ createdAt: -1 })
        .limit(25)
        .lean();
      return res.json({ success: true, sessions });
    }

    res.json({ success: true, sessions: [] });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});
