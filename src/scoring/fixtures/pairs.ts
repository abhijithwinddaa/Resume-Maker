import type { ResumeData } from "../../types/resume.js";
import { DEFAULT_SECTION_ORDER } from "../../types/resume.js";

/**
 * Resume + job description pairs with hand-labelled requirements.
 *
 * Used two ways: to measure how much the score moves between runs and models
 * (scripts/score-baseline.ts), and as the answer key for the code-based
 * scorer's tests. All people and companies here are made up.
 */

export interface ScoringPair {
  id: string;
  /** What this pair is meant to exercise. */
  note: string;
  resume: ResumeData;
  jobDescription: string;
  /** Terms a careful human reader would pull from the job description. */
  labels: {
    mustHave: string[];
    niceToHave: string[];
  };
}

function resume(parts: Partial<ResumeData> & Pick<ResumeData, "contact">): ResumeData {
  return {
    summary: "",
    education: [],
    experience: [],
    showExperience: true,
    projects: [],
    skills: [],
    achievements: [],
    certificates: [],
    showCertificates: false,
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    ...parts,
  };
}

const contact = (name: string, handle: string) => ({
  name,
  phone: "+91 90000 00000",
  email: `${handle}@example.com`,
  linkedin: `linkedin.com/in/${handle}`,
  github: `github.com/${handle}`,
  portfolio: "",
});

export const SCORING_PAIRS: ScoringPair[] = [
  {
    id: "frontend-intern-partial",
    note: "Weak bullets, about half the named tools present.",
    resume: resume({
      contact: contact("Riya Sharma", "riya-sharma"),
      summary:
        "Final-year computer science student who has built web interfaces with React and JavaScript in an internship and college projects.",
      education: [
        {
          university: "Sample College of Engineering",
          location: "Hyderabad",
          degree: "B.Tech in Computer Science",
          yearRange: "2021 - 2025",
          cgpa: "8.1",
        },
      ],
      experience: [
        {
          company: "ShopCo",
          role: "Frontend Developer Intern",
          location: "Remote",
          dateRange: "Jan 2025 - Jun 2025",
          bullets: [
            "Worked on the checkout page",
            "Helped with testing of the cart",
            "Responsible for UI components",
          ],
        },
      ],
      projects: [
        {
          title: "Campus Events App",
          githubLink: "",
          liveLink: "",
          techStack: "React, Firebase",
          bullets: [
            "Built an events app for college clubs using React and Firebase",
            "Added login and event reminders",
          ],
        },
      ],
      skills: [
        { label: "Languages", skills: "JavaScript, TypeScript, HTML, CSS" },
        { label: "Frameworks", skills: "React, Node.js, Express" },
        { label: "Tools", skills: "Git, Firebase, Figma" },
      ],
      achievements: [{ text: "Finalist in a college hackathon with 40 teams" }],
    }),
    jobDescription: `Frontend Developer Intern (React), Fresher / 0-1 years

We are looking for a Frontend Developer Intern to build our customer web app.

Responsibilities:
- Build responsive UI with React and TypeScript
- Write unit tests with Jest and React Testing Library
- Work with REST APIs and the backend team
- Ship features through our CI/CD pipeline (GitHub Actions)
- Use Docker for local development

Requirements:
- Strong JavaScript, TypeScript and React
- Testing with Jest
- Familiar with Git and REST APIs
- Good communication skills

Nice to have: Tailwind CSS, Next.js`,
    labels: {
      mustHave: ["React", "TypeScript", "JavaScript", "Jest", "REST APIs", "Git"],
      niceToHave: [
        "React Testing Library",
        "CI/CD",
        "GitHub Actions",
        "Docker",
        "Tailwind CSS",
        "Next.js",
        "responsive UI",
        "unit tests",
        "communication",
      ],
    },
  },
  {
    id: "data-analyst-gap",
    note: "Different tool for the same job (Power BI vs Tableau); missing statistics terms.",
    resume: resume({
      contact: contact("Arjun Mehta", "arjun-mehta"),
      summary:
        "Commerce graduate with a data analytics certificate. Comfortable with SQL, Excel and Power BI for reporting.",
      education: [
        {
          university: "Sample University",
          location: "Pune",
          degree: "B.Com",
          yearRange: "2021 - 2024",
          cgpa: "7.4",
        },
      ],
      showExperience: false,
      projects: [
        {
          title: "Retail Sales Dashboard",
          githubLink: "",
          liveLink: "",
          techStack: "Power BI, SQL, Excel",
          bullets: [
            "Built a Power BI dashboard on 2 years of store sales data to track revenue by region",
            "Wrote SQL queries to join orders, customers and products tables",
            "Cleaned 50,000 rows in Excel using pivot tables and lookups",
          ],
        },
        {
          title: "Customer Churn Analysis",
          githubLink: "",
          liveLink: "",
          techStack: "Python, pandas",
          bullets: [
            "Analysed a telecom dataset in Python with pandas to find the main reasons customers leave",
            "Presented findings to a class of 60 students",
          ],
        },
      ],
      skills: [
        { label: "Tools", skills: "SQL, Excel, Power BI, Python, pandas" },
        { label: "Other", skills: "Data cleaning, Reporting" },
      ],
      achievements: [{ text: "Completed a 6-month data analytics certificate" }],
    }),
    jobDescription: `Junior Data Analyst (Fresher)

About the role
You will help the growth team understand user behaviour and report on key metrics.

What you will do
- Write SQL queries to pull and combine data from our warehouse
- Build dashboards in Tableau for the business teams
- Analyse A/B tests and explain the results
- Use Python (pandas) for deeper analysis
- Present insights to stakeholders

Must have
- SQL
- Excel
- Python
- Basic statistics, including hypothesis testing

Good to have
- Tableau or Power BI
- Experience with A/B testing
- Knowledge of Google Analytics`,
    labels: {
      mustHave: ["SQL", "Excel", "Python", "statistics", "hypothesis testing"],
      niceToHave: [
        "Tableau",
        "Power BI",
        "A/B testing",
        "pandas",
        "dashboards",
        "Google Analytics",
        "stakeholders",
      ],
    },
  },
  {
    id: "backend-java-strong",
    note: "Strong match with good bullets; a few stretch items missing.",
    resume: resume({
      contact: contact("Sneha Iyer", "sneha-iyer"),
      summary:
        "Backend developer with one internship building REST APIs in Java and Spring Boot, backed by MySQL and tested with JUnit.",
      education: [
        {
          university: "Sample Institute of Technology",
          location: "Chennai",
          degree: "B.E. in Information Technology",
          yearRange: "2020 - 2024",
          cgpa: "8.6",
        },
      ],
      experience: [
        {
          company: "LedgerWorks",
          role: "Backend Developer Intern",
          location: "Chennai",
          dateRange: "Jan 2024 - Jun 2024",
          bullets: [
            "Built 12 REST APIs in Java and Spring Boot for the invoicing service",
            "Reduced average response time by about 30% by adding indexes to MySQL tables",
            "Wrote JUnit tests covering the payment and refund flows",
            "Packaged the service with Docker for the staging environment",
          ],
        },
      ],
      projects: [
        {
          title: "Library Management System",
          githubLink: "",
          liveLink: "",
          techStack: "Java, Spring Boot, MySQL",
          bullets: [
            "Designed a Spring Boot service with role-based access for 3 user types",
            "Modelled 8 tables in MySQL and wrote the data access layer with Hibernate",
          ],
        },
      ],
      skills: [
        { label: "Languages", skills: "Java, SQL" },
        { label: "Backend", skills: "Spring Boot, Hibernate, REST APIs, JUnit" },
        { label: "Tools", skills: "MySQL, Docker, Git, Postman" },
      ],
      achievements: [{ text: "Solved 300+ problems on a coding practice site" }],
    }),
    jobDescription: `Software Engineer, Backend (Java), 0-2 years

We build payment infrastructure for small businesses.

Responsibilities
- Design and build microservices in Java and Spring Boot
- Develop REST APIs used by our web and mobile apps
- Work with MySQL or PostgreSQL
- Write unit tests with JUnit
- Deploy with Docker and Kubernetes on AWS

Requirements
- Java and Spring Boot
- REST APIs
- A relational database (MySQL or PostgreSQL)
- Git
- Good problem-solving skills

Preferred
- Kafka
- Exposure to AWS
- Understanding of system design`,
    labels: {
      mustHave: ["Java", "Spring Boot", "REST APIs", "MySQL", "Git"],
      niceToHave: [
        "microservices",
        "PostgreSQL",
        "JUnit",
        "unit tests",
        "Docker",
        "Kubernetes",
        "AWS",
        "Kafka",
        "system design",
        "problem-solving",
      ],
    },
  },
];
