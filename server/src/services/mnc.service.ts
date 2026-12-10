import { Job, WorkplaceType, ExperienceTier } from '../types.js';
import { calibrateSalaryByExperience } from '../utils/jobCalibration.js';

interface MncFeedTemplate {
  company: string;
  domain: string;
  portalUrl: string;
  salary: string;
  roles: Array<{
    title: string;
    location: string;
    city: string;
    workplaceType: WorkplaceType;
    experienceLevel: ExperienceTier;
    department: string;
    url: string;
    type: 'full-time' | 'internship';
    snippet: string;
    responsibilities: string[];
    requirements: string[];
  }>;
}

function buildMncHiringIntel(companyName: string, roleTitle: string, domain: string) {
  const clean = companyName.replace(/[^a-zA-Z0-9 ]/g, '').trim();
  return {
    recruiterTitle: `${clean} Talent Acquisition Lead`,
    recruiterEmailPattern: `talent@${domain} or careers@${domain}`,
    linkedinRecruiterUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`"Recruiter" OR "Talent Acquisition" ${clean}`)}`,
    linkedinManagerUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`"Hiring Manager" OR "Lead" ${clean}`)}`,
    connectionNote: `Hi! I saw the ${roleTitle} opening at ${clean}. With my background in ${roleTitle} and dedicated focus on delivering impactful operational results, I would love to connect and follow your team's work.`
  };
}

export class MncService {
  private static MNC_LIST: MncFeedTemplate[] = [
    {
      company: 'Google',
      domain: 'google.com',
      portalUrl: 'https://www.google.com/about/careers/applications/jobs/results',
      salary: '₹24 - 42 LPA',
      roles: [
        {
          title: 'Software Engineer, Early Career / University Graduate',
          location: 'Bengaluru / Hyderabad, India / Remote',
          city: 'Bengaluru / Hyderabad',
          workplaceType: 'hybrid',
          experienceLevel: 'fresher',
          department: 'Core Engineering',
          url: 'https://www.google.com/about/careers/applications/jobs/results?q=Software%20Engineer',
          type: 'full-time',
          snippet: 'Build next-generation technologies that change how billions connect, explore, and interact.',
          responsibilities: [
            'Design and develop high-scale software solutions across Google products.',
            'Collaborate with global teams to optimize distributed computing systems.',
            'Maintain strict adherence to code health, test coverage, and security standards.'
          ],
          requirements: [
            'Bachelor’s degree in Computer Science, related technical field, or equivalent practical experience.',
            'Experience with software development in one or more general purpose programming languages (C++, Java, Python, JavaScript/TypeScript).',
            'Strong foundation in data structures, algorithms, and software design patterns.'
          ]
        },
        {
          title: 'Associate Software Developer (Web & Cloud)',
          location: 'Bengaluru, India',
          city: 'Bengaluru',
          workplaceType: 'hybrid',
          experienceLevel: 'junior',
          department: 'Google Cloud Platform',
          url: 'https://www.google.com/about/careers/applications/jobs/results?q=Google%20Cloud%20Developer',
          type: 'full-time',
          snippet: 'Design and develop cloud infrastructure, microservices, and client-facing web portals.',
          responsibilities: [
            'Build frontend interfaces and backend cloud microservices for enterprise cloud users.',
            'Optimize web bundle sizes, asset delivery pipelines, and Core Web Vitals.',
            'Partner with UX researchers to design accessible, enterprise-grade cloud dashboards.'
          ],
          requirements: [
            '1+ years of software development experience with React, TypeScript, or modern web frameworks.',
            'Understanding of cloud architectures, containerization, and REST / gRPC protocols.',
            'Passion for developer velocity and high-uptime production systems.'
          ]
        }
      ]
    },
    {
      company: 'Microsoft',
      domain: 'microsoft.com',
      portalUrl: 'https://careers.microsoft.com',
      salary: '₹22 - 38 LPA',
      roles: [
        {
          title: 'Software Engineer (Frontend / React / TypeScript)',
          location: 'Noida / Hyderabad / Bengaluru, India',
          city: 'Noida / Delhi-NCR',
          workplaceType: 'hybrid',
          experienceLevel: 'junior',
          department: 'Experiences & Devices / Azure',
          url: 'https://jobs.careers.microsoft.com/global/en/search?q=Software%20Engineer%20React',
          type: 'full-time',
          snippet: 'Work on cutting-edge enterprise cloud interfaces and web applications using modern React and TypeScript.',
          responsibilities: [
            'Architect scalable React component libraries with TypeScript and accessibility standards.',
            'Integrate telemetry and real-user monitoring to track client performance and error rates.',
            'Collaborate closely with designers and product managers to ship agile iterations.'
          ],
          requirements: [
            'Proficiency in React, TypeScript, CSS-in-JS, and modern frontend toolchains.',
            'Solid comprehension of asynchronous state management and cross-browser quirks.',
            'Track record of building responsive, performant user interfaces.'
          ]
        },
        {
          title: 'Full Stack Engineer - Cloud & AI Innovation',
          location: 'Bengaluru / Hyderabad, India / Hybrid',
          city: 'Bengaluru',
          workplaceType: 'hybrid',
          experienceLevel: 'mid-senior',
          department: 'Microsoft AI & Copilot',
          url: 'https://jobs.careers.microsoft.com/global/en/search?q=Full%20Stack%20Engineer',
          type: 'full-time',
          snippet: 'Collaborate with global teams to build AI-assisted developer tools and web platforms.',
          responsibilities: [
            'Develop end-to-end features integrating LLM capabilities into developer tooling.',
            'Design scalable microservices with caching, queue processing, and low-latency storage.',
            'Champion software craftsmanship and automated end-to-end testing.'
          ],
          requirements: [
            'Experience building full-stack applications with Node.js/C# and React/TypeScript.',
            'Familiarity with cloud platforms (Azure, AWS) and AI prompt engineering / API integration.',
            'Strong problem-solving capability in high-scale distributed environments.'
          ]
        }
      ]
    },
    {
      company: 'Amazon',
      domain: 'amazon.com',
      portalUrl: 'https://www.amazon.jobs',
      salary: '₹22 - 40 LPA',
      roles: [
        {
          title: 'Software Development Engineer I (SDE 1)',
          location: 'Gurgaon / Noida / Hyderabad / Bengaluru, India',
          city: 'Noida / Delhi-NCR',
          workplaceType: 'hybrid',
          experienceLevel: 'fresher',
          department: 'AWS / Retail Technology',
          url: 'https://www.amazon.jobs/en/search?base_query=SDE+I&loc_query=India',
          type: 'full-time',
          snippet: 'Solve high-scale distributed systems challenges, architect resilient REST services, and optimize web applications.',
          responsibilities: [
            'Write clean, maintainable code for distributed service components.',
            'Participate in on-call rotations, code reviews, and operational reviews.',
            'Implement automated tests and ensure operational excellence across service tiers.'
          ],
          requirements: [
            'Bachelor’s degree in Computer Science or related STEM field.',
            'Experience with Java, C++, Python, or TypeScript and object-oriented design.',
            'Strong understanding of algorithms, complexity analysis, and database fundamentals.'
          ]
        },
        {
          title: 'Front End Engineer (React / Next.js)',
          location: 'Bengaluru, India / Remote',
          city: 'Remote',
          workplaceType: 'remote',
          experienceLevel: 'junior',
          department: 'Amazon Consumer Web',
          url: 'https://www.amazon.jobs/en/search?base_query=Front+End+Engineer&loc_query=India',
          type: 'full-time',
          snippet: 'Craft rich, highly-accessible user experiences supporting millions of customer interactions daily.',
          responsibilities: [
            'Build frontend features optimized for high-traffic customer checkout and product detail pages.',
            'Optimize initial page load performance, Core Web Vitals, and responsive layouts.',
            'Build reusable, documented UI component libraries.'
          ],
          requirements: [
            'Experience with React, Next.js, Redux, and modern browser APIs.',
            'Demonstrated ability to write accessible HTML and CSS conforming to WCAG standards.',
            'Experience with performance profiling and unit testing frameworks.'
          ]
        }
      ]
    },
    {
      company: 'Accenture',
      domain: 'accenture.com',
      portalUrl: 'https://www.accenture.com/in-en/careers',
      salary: '₹6.5 - 14 LPA (Digital Specialization)',
      roles: [
        {
          title: 'Associate Software Engineer (ASE) - Digital & Cloud',
          location: 'Noida / Gurugram / Bengaluru / Pune, India',
          city: 'Noida / Delhi-NCR',
          workplaceType: 'hybrid',
          experienceLevel: 'fresher',
          department: 'Technology Centers of Excellence',
          url: 'https://www.accenture.com/in-en/careers/jobsearch?jk=Associate%20Software%20Engineer',
          type: 'full-time',
          snippet: 'Design, develop, and test software solutions across web, cloud, and modern JavaScript ecosystems.',
          responsibilities: [
            'Develop client-facing web applications and enterprise cloud integrations.',
            'Participate in sprint planning, agile standups, and QA validation.',
            'Document technical designs and software release notes.'
          ],
          requirements: [
            'Degree in engineering, IT, or related fields with strong programming fundamentals.',
            'Understanding of JavaScript, HTML/CSS, React or Angular, and SQL databases.',
            'Strong analytical thinking and willingness to learn emerging cloud platforms.'
          ]
        }
      ]
    },
    {
      company: 'Tata Consultancy Services (TCS)',
      domain: 'tcs.com',
      portalUrl: 'https://ibegin.tcs.com',
      salary: '₹7.0 - 15 LPA (TCS Digital Cadre)',
      roles: [
        {
          title: 'Digital Systems Engineer - React & Node.js',
          location: 'Delhi-NCR / Noida / Pune / Bengaluru',
          city: 'Noida / Delhi-NCR',
          workplaceType: 'hybrid',
          experienceLevel: 'junior',
          department: 'Digital Interactive Services',
          url: 'https://ibegin.tcs.com/iBegin/jobs/search',
          type: 'full-time',
          snippet: 'Develop customer-centric enterprise applications utilizing React, Node.js, and cloud services.',
          responsibilities: [
            'Build responsive single-page applications and RESTful backend microservices.',
            'Work closely with client technical architects on legacy modernization projects.',
            'Ensure software compliance with international security and accessibility guidelines.'
          ],
          requirements: [
            'Experience with React, Node.js, Express, and relational database systems.',
            'Understanding of software engineering lifecycle (SDLC) and Git version control.',
            'Good interpersonal communication and collaborative teamwork abilities.'
          ]
        }
      ]
    },
    {
      company: 'Infosys',
      domain: 'infosys.com',
      portalUrl: 'https://career.infosys.com',
      salary: '₹8.0 - 16 LPA (Specialist Programmer)',
      roles: [
        {
          title: 'Specialist Programmer (Full Stack Web & Cloud)',
          location: 'Chandigarh / Noida / Bengaluru / Pune, India',
          city: 'Noida / Delhi-NCR',
          workplaceType: 'hybrid',
          experienceLevel: 'junior',
          department: 'Infosys Digital Core',
          url: 'https://career.infosys.com/joblist',
          type: 'full-time',
          snippet: 'Design modern web applications, microservices architectures, and performance-critical systems.',
          responsibilities: [
            'Lead implementation of mission-critical full stack digital transformation features.',
            'Write clean, modular code with automated continuous integration and testing.',
            'Optimize database queries and cloud infrastructure resources.'
          ],
          requirements: [
            'Strong foundation in full stack development (React, Node.js, TypeScript, PostgreSQL).',
            'Solid comprehension of system design, caching patterns, and microservices.',
            'Demonstrated competitive programming or open-source software project contributions.'
          ]
        }
      ]
    },
    {
      company: 'Capgemini',
      domain: 'capgemini.com',
      portalUrl: 'https://www.capgemini.com/careers',
      salary: '₹7.5 - 14.5 LPA',
      roles: [
        {
          title: 'Software Developer - React & Full Stack Node.js',
          location: 'Noida / Gurugram / Mumbai / Pune, India',
          city: 'Noida / Delhi-NCR',
          workplaceType: 'hybrid',
          experienceLevel: 'junior',
          department: 'Cloud & Custom Applications',
          url: 'https://www.capgemini.com/in-en/careers/job-search/?search=React',
          type: 'full-time',
          snippet: 'Deliver modern web client solutions and API integrations for Fortune 500 digital transformation projects.',
          responsibilities: [
            'Develop modular React frontends paired with robust Node.js backend services.',
            'Coordinate with cross-geography engineering pods and product stakeholders.',
            'Participate in code reviews and automated testing automation.'
          ],
            requirements: [
            'Hands-on experience with React, TypeScript, Redux, and Node.js.',
            'Familiarity with SQL / NoSQL database design and RESTful endpoints.',
            'High adaptability to evolving project requirements in agile sprints.'
          ]
        }
      ]
    },
    {
      company: 'Flipkart',
      domain: 'flipkart.com',
      portalUrl: 'https://www.flipkartcareers.com',
      salary: '₹18 - 32 LPA',
      roles: [
        {
          title: 'SDE-1 (UI / Frontend & Full Stack)',
          location: 'Bengaluru / Hybrid India',
          city: 'Bengaluru',
          workplaceType: 'hybrid',
          experienceLevel: 'junior',
          department: 'Consumer Engineering',
          url: 'https://www.flipkartcareers.com/#!/joblist',
          type: 'full-time',
          snippet: 'Build ultra-fast mobile & web e-commerce experiences handling Big Billion Days scale.',
          responsibilities: [
            'Develop high-throughput React/Next.js web storefronts and checkout flows.',
            'Optimize bundle loading and edge caching for low-bandwidth devices.'
          ],
          requirements: [
            'Strong JavaScript, TypeScript, React.js, and Node.js skills.',
            'Experience with performance optimization and scalable UI state.'
          ]
        }
      ]
    },
    {
      company: 'Swiggy',
      domain: 'swiggy.in',
      portalUrl: 'https://careers.swiggy.com',
      salary: '₹16 - 28 LPA',
      roles: [
        {
          title: 'Software Development Engineer I (Full Stack / MERN)',
          location: 'Bengaluru / Remote Friendly India',
          city: 'Bengaluru',
          workplaceType: 'remote',
          experienceLevel: 'junior',
          department: 'Storefront & Delivery',
          url: 'https://careers.swiggy.com/#/careers',
          type: 'full-time',
          snippet: 'Build real-time order tracking dashboards, Instamart web surfaces, and partner portals.',
          responsibilities: [
            'Ship customer-facing React/Next.js web interfaces and Node.js APIs.',
            'Collaborate with product and design on rapid growth experiments.'
          ],
          requirements: [
            '1+ years building production React, TypeScript, and Node.js applications.',
            'Strong fundamentals in REST APIs, Redis, and SQL/NoSQL.'
          ]
        }
      ]
    },
    {
      company: 'PhonePe',
      domain: 'phonepe.com',
      portalUrl: 'https://www.phonepe.com/careers/',
      salary: '₹18 - 30 LPA',
      roles: [
        {
          title: 'Software Engineer - Web & Merchant Dashboards',
          location: 'Bengaluru / Pune / Delhi-NCR',
          city: 'Bengaluru',
          workplaceType: 'hybrid',
          experienceLevel: 'junior',
          department: 'Merchant Tech',
          url: 'https://www.phonepe.com/careers/',
          type: 'full-time',
          snippet: 'Engineer reliable, high-security payment dashboards serving 40M+ Indian merchants.',
          responsibilities: [
            'Build high-reliability React + TypeScript dashboards and settlement portals.',
            'Ensure strict security, authentication, and zero-downtime deployments.'
          ],
          requirements: [
            'Proficiency in React, TypeScript, modern CSS, and backend APIs.',
            'Strong debugging and problem-solving skills.'
          ]
        }
      ]
    },
    {
      company: 'Zoho',
      domain: 'zoho.com',
      portalUrl: 'https://www.zoho.com/careers/',
      salary: '₹8.5 - 16 LPA',
      roles: [
        {
          title: 'Software Developer (Full Stack / Web)',
          location: 'Chennai / Tenkasi / Hybrid India',
          city: 'Chennai',
          workplaceType: 'hybrid',
          experienceLevel: 'fresher',
          department: 'Zoho SaaS Suite',
          url: 'https://www.zoho.com/careers/',
          type: 'full-time',
          snippet: 'Craft clean, zero-bloat web applications powering 100M+ global business users.',
          responsibilities: [
            'Build fast, responsive web modules in JavaScript, React, and backend services.',
            'Write clean, maintainable code with strong attention to performance.'
          ],
          requirements: [
            'Strong core programming in JavaScript/TypeScript, Java/Node.js, and SQL.',
            'Passion for building end-to-end SaaS products.'
          ]
        }
      ]
    },
    {
      company: 'Amazon',
      domain: 'amazon.jobs',
      portalUrl: 'https://www.amazon.jobs/en/job_categories/operations-it-support-engineering',
      salary: '₹14 - 24 LPA',
      roles: [
        {
          title: 'Operations Management Trainee / Pathways Intern',
          location: 'Delhi-NCR / Bengaluru / Hyderabad, India',
          city: 'Delhi-NCR / Bengaluru',
          workplaceType: 'hybrid',
          experienceLevel: 'fresher',
          department: 'Operations & Supply Chain',
          url: 'https://www.amazon.jobs/en/jobs/pathways-ops',
          type: 'full-time',
          snippet: 'Lead operational excellence, process optimization, and fulfillment workflows across Amazon India networks.',
          responsibilities: [
            'Oversee daily logistics workflows, capacity planning, and shift management metrics.',
            'Drive continuous improvement (Kaizen / Lean) to streamline delivery SLAs.',
            'Collaborate with analytics and supply chain partners to forecast resource requirements.'
          ],
          requirements: [
            'MBA / PGDM or Bachelor’s degree in Business Administration, Operations, or related field.',
            'Strong proficiency in MS Excel, data-driven reporting, and operational problem solving.',
            'Demonstrated leadership, adaptability, and cross-functional team communication.'
          ]
        },
        {
          title: 'Brand Specialist / Category Management Associate',
          location: 'Bengaluru / Gurgaon, India / Remote',
          city: 'Gurgaon',
          workplaceType: 'hybrid',
          experienceLevel: 'fresher',
          department: 'Brand Management & Seller Services',
          url: 'https://www.amazon.jobs/en/jobs/brand-specialist',
          type: 'full-time',
          snippet: 'Grow top national brands on Amazon marketplace through strategic marketing, catalog health, and campaign optimization.',
          responsibilities: [
            'Partner with brand managers to optimize digital presence, promotional events, and conversion funnels.',
            'Analyze weekly sales trends, customer reviews, and marketplace competition.',
            'Deliver executive presentations on brand performance and revenue milestones.'
          ],
          requirements: [
            'MBA / PGDM in Marketing, General Management, or relevant experience.',
            'Hands-on expertise in MS PowerPoint, MS Excel, and digital brand positioning.',
            'Excellent presentation, client stakeholder management, and creative strategy skills.'
          ]
        }
      ]
    },
    {
      company: 'Deloitte',
      domain: 'deloitte.com',
      portalUrl: 'https://www2.deloitte.com/in/en/careers.html',
      salary: '₹11 - 18 LPA',
      roles: [
        {
          title: 'Management Trainee - Strategy & Operations Advisory',
          location: 'Gurgaon / Noida / Mumbai / Bengaluru, India',
          city: 'Gurgaon / Noida',
          workplaceType: 'hybrid',
          experienceLevel: 'fresher',
          department: 'Strategy & Operations',
          url: 'https://jobs2.deloitte.com/in/en',
          type: 'full-time',
          snippet: 'Advise leading enterprises on organizational restructuring, supply chain transformation, and growth strategies.',
          responsibilities: [
            'Conduct secondary market research, benchmark competitor operating models, and structure analytical models.',
            'Synthesize findings into high-impact client decks using MS PowerPoint.',
            'Support project leads during stakeholder workshops and management review meetings.'
          ],
          requirements: [
            'MBA / PGDM in Operations, Marketing, General Management, or Strategy.',
            'Strong business acumen, analytical mindset, and verbal communication.',
            'Proficiency in MS Office Suite (Word, Excel, PowerPoint).'
          ]
        }
      ]
    },
    {
      company: 'Hindustan Unilever (HUL)',
      domain: 'hul.co.in',
      portalUrl: 'https://careers.unilever.com',
      salary: '₹14 - 22 LPA',
      roles: [
        {
          title: 'Brand Management & Marketing Operations Trainee',
          location: 'Mumbai / Delhi-NCR, India',
          city: 'Mumbai / Delhi-NCR',
          workplaceType: 'hybrid',
          experienceLevel: 'fresher',
          department: 'Marketing & Brand Strategy',
          url: 'https://careers.unilever.com/india',
          type: 'full-time',
          snippet: 'Shape brand narratives and consumer engagement strategies for household consumer brands across South Asia.',
          responsibilities: [
            'Coordinate multi-channel advertising campaigns, packaging revisions, and retailer activations.',
            'Track consumer feedback, retail distribution metrics, and campaign ROI.',
            'Draft creative briefs in alignment with global brand guidelines.'
          ],
          requirements: [
            'MBA in Marketing / Communications or General Management.',
            'Creative flair, content creation awareness, and structured presentation skills.',
            'Ability to adapt quickly in fast-paced retail consumer environments.'
          ]
        }
      ]
    },
    {
      company: 'Flipkart',
      domain: 'flipkartcareers.com',
      portalUrl: 'https://www.flipkartcareers.com',
      salary: '₹12 - 20 LPA',
      roles: [
        {
          title: 'Operations & Supply Chain Management Trainee',
          location: 'Bengaluru / Gurgaon, India',
          city: 'Gurgaon',
          workplaceType: 'hybrid',
          experienceLevel: 'fresher',
          department: 'Supply Chain Operations',
          url: 'https://www.flipkartcareers.com',
          type: 'full-time',
          snippet: 'Drive warehouse operations, inventory planning, and last-mile delivery efficiency across Tier 1 and Tier 2 cities.',
          responsibilities: [
            'Monitor day-to-day dispatch metrics, vendor SLAs, and inventory audits.',
            'Identify workflow bottlenecks and pilot automation in fulfillment centers.',
            'Prepare weekly KPI reports for senior operations leadership.'
          ],
          requirements: [
            'MBA / PGDM in Operations, Supply Chain, or Business Management.',
            'Solid analytical abilities with MS Excel (VLOOKUP, Pivot Tables) and PowerPoint.',
            'Proactive problem-solver with strong adaptability.'
          ]
        }
      ]
    },
    {
      company: 'Paytm',
      domain: 'paytm.com',
      portalUrl: 'https://paytm.com/careers',
      salary: '₹8 - 15 LPA',
      roles: [
        {
          title: 'Software Engineer - Full Stack (React / Node.js)',
          location: 'Noida, Sector 126, Uttar Pradesh / Delhi-NCR',
          city: 'Noida / Delhi-NCR',
          workplaceType: 'hybrid',
          experienceLevel: 'junior',
          department: 'Payments & Merchant Tech',
          url: 'https://paytm.com/careers',
          type: 'full-time',
          snippet: 'Build high-throughput merchant dashboards and payment checkout experiences in Noida.',
          responsibilities: [
            'Develop responsive React/Next.js frontend interfaces and Node.js APIs.',
            'Collaborate with product and payment gateway teams in Noida NCR.'
          ],
          requirements: [
            '1-2 years experience in React, TypeScript, Node.js, and REST APIs.',
            'Strong debugging and SQL/MongoDB fundamentals.'
          ]
        }
      ]
    },
    {
      company: 'HCLTech',
      domain: 'hcltech.com',
      portalUrl: 'https://www.hcltech.com/careers',
      salary: '₹4.5 - 8.5 LPA',
      roles: [
        {
          title: 'Graduate Engineer Trainee / Junior Software Developer',
          location: 'Noida / Greater Noida / Lucknow, India',
          city: 'Noida / Greater Noida',
          workplaceType: 'hybrid',
          experienceLevel: 'fresher',
          department: 'Digital & Cloud Engineering',
          url: 'https://www.hcltech.com/careers',
          type: 'full-time',
          snippet: 'Kickstart your software engineering career at HCLTech Noida campus with enterprise cloud and web training.',
          responsibilities: [
            'Assist in developing and testing web applications and enterprise microservices.',
            'Collaborate with senior architects across Noida engineering squads.'
          ],
          requirements: [
            'B.Tech / M.Tech / MCA fresher or 0-1 yrs experience in JavaScript, Python, or Java.',
            'Good analytical and communication skills.'
          ]
        }
      ]
    },
    {
      company: 'Zomato',
      domain: 'zomato.com',
      portalUrl: 'https://www.zomato.com/careers',
      salary: '₹10 - 16 LPA',
      roles: [
        {
          title: 'Software Development Engineer I (Frontend / Full Stack)',
          location: 'Gurugram / Gurgaon, Delhi-NCR, India',
          city: 'Gurgaon / Delhi-NCR',
          workplaceType: 'onsite',
          experienceLevel: 'junior',
          department: 'Consumer & Restaurant Tech',
          url: 'https://www.zomato.com/careers',
          type: 'full-time',
          snippet: 'Ship consumer-facing web & mobile-web experiences for millions of daily food orders from Gurugram HQ.',
          responsibilities: [
            'Optimize React/Next.js storefront performance and real-time order tracking.',
            'Build scalable Node.js / Go backend integrations.'
          ],
          requirements: [
            '0-2 years experience with React, JavaScript/TypeScript, and modern web APIs.',
            'Strong product ownership mindset.'
          ]
        },
        {
          title: 'Operations & Growth Associate (Management Trainee)',
          location: 'Gurugram / Noida, Delhi-NCR, India',
          city: 'Gurgaon / Noida',
          workplaceType: 'onsite',
          experienceLevel: 'fresher',
          department: 'City Operations & Growth',
          url: 'https://www.zomato.com/careers',
          type: 'full-time',
          snippet: 'Drive restaurant partner onboarding, city logistics SLAs, and regional growth campaigns in Delhi-NCR.',
          responsibilities: [
            'Analyze city-level delivery metrics using MS Excel and operational dashboards.',
            'Coordinate with restaurant partners and fleet leads.'
          ],
          requirements: [
            'BBA / MBA / Graduate fresher with strong MS Excel, presentation, and analytical skills.'
          ]
        }
      ]
    },
    {
      company: 'Adobe',
      domain: 'adobe.com',
      portalUrl: 'https://careers.adobe.com',
      salary: '₹12 - 18 LPA',
      roles: [
        {
          title: 'Member of Technical Staff - 1 (Junior Full Stack)',
          location: 'Noida, Sector 132 / Bengaluru, India',
          city: 'Noida / Bengaluru',
          workplaceType: 'hybrid',
          experienceLevel: 'junior',
          department: 'Creative Cloud Web',
          url: 'https://careers.adobe.com/us/en/search-results?keywords=Noida',
          type: 'full-time',
          snippet: 'Engineer next-gen Creative Cloud web tools and collaborative UI components at Adobe Noida.',
          responsibilities: [
            'Build high-performance TypeScript/React web components and backend services.',
            'Ensure accessibility, unit test coverage, and smooth user workflows.'
          ],
          requirements: [
            '0-2 years experience in TypeScript, React, Node.js, and data structures.'
          ]
        }
      ]
    }
  ];

  public static getMncJobs(): Job[] {
    const jobs: Job[] = [];

    for (const mnc of this.MNC_LIST) {
      for (let i = 0; i < mnc.roles.length; i++) {
        const role = mnc.roles[i];
        jobs.push({
          id: `mnc_${mnc.company.toLowerCase().replace(/\s+/g, '')}_${i + 1}`,
          title: role.title,
          company: mnc.company,
          companyDomain: mnc.domain,
          location: role.location,
          city: role.city,
          isRemote: role.workplaceType === 'remote',
          workplaceType: role.workplaceType,
          experienceLevel: role.experienceLevel,
          type: role.type,
          source: 'mnc',
          directApplyUrl: role.url,
          descriptionSnippet: `${role.snippet} Direct official application on ${mnc.company} Careers portal.`,
          fullDescription: `### Career Opportunity at ${mnc.company}\n${role.snippet}\n\nJoin our world-class engineering team to work on projects that impact millions of users across the globe. We provide an environment where your engineering curiosity and initiative are supported with immense scale and mentorship.`,
          responsibilities: role.responsibilities,
          requirements: role.requirements,
          salary: calibrateSalaryByExperience(role.title, role.experienceLevel, mnc.salary),
          department: role.department,
          benefits: [
            'Comprehensive Health & Family Insurance',
            'Annual Performance Bonuses & Stock Units (RSUs)',
            'Tuition Reimbursement & Certification Sponsorship',
            'Subsidized Meals, Cab Transport & Wellness Subscriptions'
          ],
          postedAt: 'Active Today',
          matchScore: 0,
          matchReasons: [],
          hiringTeam: buildMncHiringIntel(mnc.company, role.title, mnc.domain),
          category: 'core-career',
          isVerifiedDirect: true
        });
      }
    }

    return jobs;
  }
}
