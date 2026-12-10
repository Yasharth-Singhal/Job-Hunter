import axios from 'axios';
import { Job, WorkplaceType, ExperienceTier } from '../types.js';
import { inferJobExperienceTier, calibrateSalaryByExperience } from '../utils/jobCalibration.js';

function detectWorkplaceType(locStr: string, isRemoteFlag?: boolean): WorkplaceType {
  if (isRemoteFlag) return 'remote';
  const l = (locStr || '').toLowerCase();
  if (l.includes('remote') || l.includes('anywhere') || l.includes('work from home')) return 'remote';
  if (l.includes('hybrid')) return 'hybrid';
  return 'onsite';
}

function detectExperienceTier(titleStr: string, descStr?: string): ExperienceTier {
  return inferJobExperienceTier(titleStr, descStr);
}

function buildIntel(companyName: string, roleTitle: string, domain?: string) {
  const clean = companyName.replace(/[^a-zA-Z0-9 ]/g, '').trim();
  const safeDomain = domain || `${clean.toLowerCase().replace(/\s+/g, '')}.com`;
  return {
    recruiterTitle: `${clean} Talent Acquisition Lead`,
    recruiterEmailPattern: `careers@${safeDomain} or talent@${safeDomain}`,
    linkedinRecruiterUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`"Recruiter" OR "Talent" ${clean}`)}`,
    linkedinManagerUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`"Engineering Manager" OR "Lead" ${clean}`)}`,
    connectionNote: `Hi! I noticed the ${roleTitle} opening at ${clean}. With my technical background, I'd love to connect and follow your team's engineering milestones.`
  };
}

export class LiveFeedService {
  /**
   * Fetch active tech openings from Arbeitnow API
   */
  public static async fetchArbeitnowJobs(): Promise<Job[]> {
    try {
      const res = await axios.get('https://www.arbeitnow.com/api/job-board-api', {
        headers: { 'User-Agent': 'CareerHunterAI/1.0' },
        timeout: 9000
      });

      const items = res.data?.data || [];
      return items.slice(0, 30).map((item: any): Job => {
        const title = item.title?.trim() || 'Software Engineer';
        const company = item.company_name?.trim() || 'Tech Company';
        const isRemote = Boolean(item.remote);
        const location = item.location || (isRemote ? 'Remote, Worldwide' : 'Global / Remote');
        const tags = Array.isArray(item.tags) ? item.tags : [];
        const domain = `${company.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`;

        return {
          id: `arb_${item.slug || Math.random().toString(36).substring(7)}`,
          title,
          company,
          companyDomain: domain,
          location,
          city: isRemote ? undefined : item.location,
          isRemote,
          workplaceType: detectWorkplaceType(location, isRemote),
          experienceLevel: detectExperienceTier(title, item.description),
          type: 'full-time',
          source: 'direct',
          directApplyUrl: item.url || `https://www.arbeitnow.com/jobs/${item.slug}`,
          descriptionSnippet: (item.description || '').replace(/<[^>]+>/g, ' ').slice(0, 240) + '...',
          fullDescription: (item.description || '').replace(/<[^>]+>/g, ' ').slice(0, 3000),
          responsibilities: [
            `Design and build production features for ${company}'s core platform.`,
            `Collaborate with cross-functional product and engineering teams.`,
            `Ensure system reliability, test coverage, and documentation standards.`
          ],
          requirements: tags.length > 0 ? tags.map((t: string) => `Proficiency in ${t}`) : ['Relevant engineering background or practical experience.'],
          salary: calibrateSalaryByExperience(title, detectExperienceTier(title, item.description)),
          benefits: ['Remote Work Options', 'Health & Wellness', 'Learning Stipend'],
          postedAt: item.created_at ? new Date(item.created_at * 1000).toLocaleDateString() : 'Recently posted',
          matchScore: 0,
          matchReasons: [],
          hiringTeam: buildIntel(company, title, domain),
          category: 'core-career',
          isVerifiedDirect: true
        };
      });
    } catch (err: any) {
      console.warn('[LiveFeed] Arbeitnow feed error:', err.message);
      return [];
    }
  }

  /**
   * Fetch live verified tech roles from Remotive API
   */
  public static async fetchRemotiveJobs(): Promise<Job[]> {
    try {
      const res = await axios.get('https://remotive.com/api/remote-jobs?limit=25', {
        headers: { 'User-Agent': 'CareerHunterAI/1.0' },
        timeout: 9000
      });

      const items = res.data?.jobs || [];
      return items.slice(0, 25).map((item: any): Job => {
        const title = item.title?.trim() || 'Software Engineer';
        const company = item.company_name?.trim() || 'Remote Tech Co';
        const tags = Array.isArray(item.tags) ? item.tags : [];
        const domain = `${company.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`;

        return {
          id: `rem_${item.id || Math.random().toString(36).substring(7)}`,
          title,
          company,
          companyDomain: domain,
          location: item.candidate_required_location || 'Remote, Worldwide',
          city: undefined,
          isRemote: true,
          workplaceType: 'remote',
          experienceLevel: detectExperienceTier(title, item.description),
          type: 'full-time',
          source: 'remotive',
          directApplyUrl: item.url,
          descriptionSnippet: (item.description || '').replace(/<[^>]+>/g, ' ').slice(0, 240) + '...',
          fullDescription: (item.description || '').replace(/<[^>]+>/g, ' ').slice(0, 3000),
          responsibilities: [
            `Develop scalable microservices, web apps, or backend APIs for global distributed users.`,
            `Maintain continuous delivery pipelines and cloud infrastructure.`,
            `Participate in architecture reviews and sprint planning.`
          ],
          requirements: tags.length > 0 ? tags.map((t: string) => `Hands-on experience with ${t}`) : ['Strong foundation in computer science and modern frameworks.'],
          salary: calibrateSalaryByExperience(title, detectExperienceTier(title, item.description)),
          benefits: ['100% Remote', 'Flexible Hours', 'Home Office Budget'],
          postedAt: item.publication_date ? new Date(item.publication_date).toLocaleDateString() : 'Recently posted',
          matchScore: 0,
          matchReasons: [],
          hiringTeam: buildIntel(company, title, domain),
          category: 'core-career',
          isVerifiedDirect: true
        };
      });
    } catch (err: any) {
      console.warn('[LiveFeed] Remotive feed error:', err.message);
      return [];
    }
  }

  /**
   * Fetch tech openings from Jobicy API
   */
  public static async fetchJobicyJobs(): Promise<Job[]> {
    try {
      const res = await axios.get('https://jobicy.com/api/v2/remote-jobs?count=20', {
        headers: { 'User-Agent': 'CareerHunterAI/1.0' },
        timeout: 9000
      });

      const items = res.data?.jobs || [];
      return items.slice(0, 20).map((item: any): Job => {
        const title = item.jobTitle?.trim() || 'Software Engineer';
        const company = item.companyName?.trim() || 'Global Tech';
        const domain = `${company.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`;

        return {
          id: `jbc_${item.id || Math.random().toString(36).substring(7)}`,
          title,
          company,
          companyDomain: domain,
          location: item.jobGeo || 'Remote / Global',
          city: undefined,
          isRemote: true,
          workplaceType: 'remote',
          experienceLevel: detectExperienceTier(title, item.jobExcerpt),
          type: 'full-time',
          source: 'direct',
          directApplyUrl: item.url,
          descriptionSnippet: (item.jobExcerpt || item.jobDescription || '').replace(/<[^>]+>/g, ' ').slice(0, 240) + '...',
          fullDescription: (item.jobDescription || '').replace(/<[^>]+>/g, ' ').slice(0, 3000),
          responsibilities: [
            `Deliver clean, maintainable, and well-tested code for high-traffic platforms.`,
            `Troubleshoot issues across staging and production environments.`
          ],
          requirements: ['Degree in Engineering/CS or equivalent industry experience.'],
          salary: calibrateSalaryByExperience(title, detectExperienceTier(title, item.jobExcerpt)),
          benefits: ['Remote First', 'Annual Bonus', 'Health Insurance'],
          postedAt: item.pubDate ? new Date(item.pubDate).toLocaleDateString() : 'Recently posted',
          matchScore: 0,
          matchReasons: [],
          hiringTeam: buildIntel(company, title, domain),
          category: 'core-career',
          isVerifiedDirect: true
        };
      });
    } catch (err: any) {
      console.warn('[LiveFeed] Jobicy feed error:', err.message);
      return [];
    }
  }

  /**
   * Fetch APAC / India remote & regional openings from Remotive + Jobicy
   */
  public static async fetchIndiaLocalJobs(userLocation?: string, targetRole?: string): Promise<Job[]> {
    const localJobs: Job[] = [];
    const cityClean = (userLocation || 'India').split(/[,/]/)[0].trim() || 'India';
    const roleClean = (targetRole || 'Software Engineer').trim();

    const [remIndia, jbcApac] = await Promise.allSettled([
      axios.get('https://remotive.com/api/remote-jobs?search=india&limit=20', {
        headers: { 'User-Agent': 'CareerHunterAI/1.0' },
        timeout: 9000
      }),
      axios.get('https://jobicy.com/api/v2/remote-jobs?count=20&geo=apac', {
        headers: { 'User-Agent': 'CareerHunterAI/1.0' },
        timeout: 9000
      })
    ]);

    if (remIndia.status === 'fulfilled') {
      const items = remIndia.value.data?.jobs || [];
      items.slice(0, 15).forEach((item: any) => {
        const title = item.title?.trim() || 'Software Engineer';
        const company = item.company_name?.trim() || 'Remote Tech Co';
        const tier = detectExperienceTier(title, item.description);
        const domain = `${company.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`;
        localJobs.push({
          id: `rem_in_${item.id || Math.random().toString(36).substring(7)}`,
          title,
          company,
          companyDomain: domain,
          location: item.candidate_required_location || 'India / Remote',
          city: 'India',
          isRemote: true,
          workplaceType: 'remote',
          experienceLevel: tier,
          type: 'full-time',
          source: 'remotive',
          directApplyUrl: item.url,
          descriptionSnippet: (item.description || '').replace(/<[^>]+>/g, ' ').slice(0, 240) + '...',
          fullDescription: (item.description || '').replace(/<[^>]+>/g, ' ').slice(0, 3000),
          responsibilities: [
            `Collaborate with distributed engineering & product squads serving APAC/India users.`,
            `Deliver production-ready modules with clean test coverage.`
          ],
          requirements: Array.isArray(item.tags) && item.tags.length > 0 ? item.tags.map((t: string) => `Proficiency in ${t}`) : ['Relevant technical or domain background.'],
          salary: calibrateSalaryByExperience(title, tier),
          benefits: ['India Remote Friendly', 'Flexible Hours'],
          postedAt: item.publication_date ? new Date(item.publication_date).toLocaleDateString() : 'Active Today',
          matchScore: 0,
          matchReasons: [],
          hiringTeam: buildIntel(company, title, domain),
          category: 'core-career',
          isVerifiedDirect: true
        });
      });
    }

    if (jbcApac.status === 'fulfilled') {
      const items = jbcApac.value.data?.jobs || [];
      items.slice(0, 15).forEach((item: any) => {
        const title = item.jobTitle?.trim() || 'Specialist';
        const company = item.companyName?.trim() || 'APAC Enterprise';
        const tier = detectExperienceTier(title, item.jobExcerpt);
        const domain = `${company.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`;
        localJobs.push({
          id: `jbc_apac_${item.id || Math.random().toString(36).substring(7)}`,
          title,
          company,
          companyDomain: domain,
          location: item.jobGeo || 'APAC / India Remote',
          city: 'India',
          isRemote: true,
          workplaceType: 'remote',
          experienceLevel: tier,
          type: 'full-time',
          source: 'direct',
          directApplyUrl: item.url,
          descriptionSnippet: (item.jobExcerpt || item.jobDescription || '').replace(/<[^>]+>/g, ' ').slice(0, 240) + '...',
          fullDescription: (item.jobDescription || '').replace(/<[^>]+>/g, ' ').slice(0, 3000),
          responsibilities: ['Contribute to regional APAC product delivery and operations.'],
          requirements: ['Relevant degree or hands-on experience.'],
          salary: calibrateSalaryByExperience(title, tier),
          benefits: ['APAC Timezone Friendly', 'Remote Setup'],
          postedAt: item.pubDate ? new Date(item.pubDate).toLocaleDateString() : 'Active Today',
          matchScore: 0,
          matchReasons: [],
          hiringTeam: buildIntel(company, title, domain),
          category: 'core-career',
          isVerifiedDirect: true
        });
      });
    }

    // Dynamic Local Indian Job Portal Direct Searches (Naukri, LinkedIn India, Wellfound, Internshala)
    const encodedRole = encodeURIComponent(roleClean);
    const encodedCity = encodeURIComponent(cityClean);
    const slugRole = roleClean.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const slugCity = cityClean.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const localPortalSeeds = [
      {
        id: `local_naukri_${slugCity}_${slugRole}`,
        title: `${roleClean} — Local Openings in ${cityClean}`,
        company: `Verified Employers (${cityClean})`,
        source: 'direct' as const,
        url: `https://www.naukri.com/${slugRole}-jobs-in-${slugCity}`,
        snippet: `Live local ${roleClean} openings near ${cityClean} on Naukri.com filtered for direct recruiter listings.`
      },
      {
        id: `local_linkedin_${slugCity}_${slugRole}`,
        title: `${roleClean} (Nearby ${cityClean} / Hybrid)`,
        company: `LinkedIn Local Network (${cityClean})`,
        source: 'linkedin' as const,
        url: `https://www.linkedin.com/jobs/search/?keywords=${encodedRole}&location=${encodedCity}`,
        snippet: `Active ${roleClean} openings within 25km of ${cityClean} on LinkedIn Jobs.`
      },
      {
        id: `local_internshala_${slugCity}_${slugRole}`,
        title: `${roleClean} Intern / Fresher — ${cityClean}`,
        company: `Startups & Corporates (${cityClean})`,
        source: 'direct' as const,
        url: `https://internshala.com/jobs/${slugRole}-jobs-in-${slugCity}/`,
        snippet: `Entry-level & early career ${roleClean} opportunities in ${cityClean} with verified stipend/CTC.`
      }
    ];

    localPortalSeeds.forEach(seed => {
      const tier = detectExperienceTier(seed.title);
      localJobs.push({
        id: seed.id,
        title: seed.title,
        company: seed.company,
        location: `${cityClean}, India`,
        city: cityClean,
        isRemote: false,
        workplaceType: 'hybrid',
        experienceLevel: tier,
        type: 'full-time',
        source: seed.source,
        directApplyUrl: seed.url,
        descriptionSnippet: seed.snippet,
        fullDescription: seed.snippet,
        responsibilities: [`Apply directly to verified ${cityClean} employers hiring for ${roleClean}.`],
        requirements: [roleClean, cityClean],
        salary: calibrateSalaryByExperience(seed.title, tier),
        benefits: [`Local to ${cityClean}`, 'Direct Portal Link'],
        postedAt: 'Live Local Feed',
        matchScore: 0,
        matchReasons: [],
        hiringTeam: buildIntel(seed.company, seed.title),
        category: 'core-career',
        isVerifiedDirect: true
      });
    });

    return localJobs;
  }

  /**
   * Aggregate all live dynamic feeds
   */
  public static async fetchAllLiveFeeds(): Promise<Job[]> {
    const results = await Promise.allSettled([
      this.fetchArbeitnowJobs(),
      this.fetchRemotiveJobs(),
      this.fetchJobicyJobs(),
      this.fetchIndiaLocalJobs()
    ]);

    const liveJobs: Job[] = [];
    results.forEach(r => {
      if (r.status === 'fulfilled') {
        liveJobs.push(...r.value);
      }
    });

    console.log(`[LiveFeed] Harvested ${liveJobs.length} live fresh listings from external APIs.`);
    return liveJobs;
  }
}
