import { tokenize } from "./text.js";

/**
 * The skills the scorer recognises in a job description without asking an AI.
 *
 * One line per skill: the display name, then other spellings, separated by
 * "|". A leading "~" marks a spelling that is also an ordinary word, so it
 * only counts when written exactly like that ("Go", not "go").
 *
 * Extending this list is the main way to improve extraction. Add what real
 * job posts for Indian freshers name; keep generic verbs and filler out.
 */

export type SkillType = "hard" | "soft";

const HARD_SKILLS = `
JavaScript|js|ecmascript|es6
TypeScript|ts
Python|python3
Java|core java
~C
C++|cpp
C#|c sharp|csharp
~Go|golang
~Rust
~Swift
Kotlin
PHP
~Ruby
Scala
~R|r programming
~Dart
MATLAB
Bash|shell scripting|shell script
SQL|structured query language
HTML|html5
CSS|css3
Sass|scss
React|reactjs|react js
React Native
Next.js|nextjs
Vue|vuejs|vue js
Nuxt|nuxtjs
Angular|angularjs
Svelte
Redux|redux toolkit
Tailwind CSS|tailwind|tailwindcss
Bootstrap
Material UI|mui
jQuery
Webpack
Vite
Node.js|nodejs|~Node
~Express|expressjs|express js
NestJS|nest js
Django
~Flask
FastAPI
~Spring|spring framework
Spring Boot|springboot
Hibernate|jpa
~.NET|dotnet|asp net|net core|net framework
Laravel
Ruby on Rails|rails
GraphQL
REST APIs|~REST|restful api|restful|rest service|restful service
gRPC
WebSocket|websockets|socket io
Microservices|microservice architecture
API design|api development
MySQL
PostgreSQL|postgres|postgresql
MongoDB|mongo
SQLite
Redis
Oracle Database|oracle db|pl sql|plsql
SQL Server|mssql|ms sql
Firebase|firestore
Supabase
DynamoDB
Cassandra
Elasticsearch|elastic search
Kafka|apache kafka
RabbitMQ
Docker|containerization
Kubernetes|k8s
AWS|amazon web services
Azure|microsoft azure
GCP|google cloud|google cloud platform
Terraform
Ansible
Jenkins
GitHub Actions
GitLab CI
CI/CD|ci cd|cicd|continuous integration|continuous deployment|continuous delivery
Linux|unix
Nginx
Git|version control
GitHub
GitLab
Bitbucket
Jira
Postman
Jest
React Testing Library|rtl
Cypress
Selenium
Playwright
JUnit
TestNG
Mocha
Pytest
Unit testing|unit test
Integration testing|integration test
Manual testing
Automation testing|test automation|automated testing
API testing
Regression testing
Test cases|test case design|test plans
Agile|agile methodology|agile methodologies
Scrum
Kanban
TDD|test driven development
OOP|object oriented programming|oops|object oriented design
Data structures|dsa|data structures and algorithms
Algorithms
System design
Design patterns
Operating systems
Computer networks
DBMS|database management
Responsive design|responsive ui|responsive web design
Accessibility|a11y|wcag
Web performance|performance optimization
SEO
Figma
Adobe XD
Photoshop|adobe photoshop
Illustrator|adobe illustrator
UI/UX|ui ux|ux design|ui design|user experience
Wireframing|wireframes
Prototyping|prototypes
Android|android development
iOS|ios development
Flutter
~Excel|ms excel|microsoft excel|advanced excel
Power BI|powerbi
Tableau
Looker|looker studio|google data studio
Google Analytics|ga4
Google Sheets
pandas
NumPy
Matplotlib
Seaborn
scikit-learn|sklearn|scikit learn
TensorFlow
PyTorch
Keras
Machine learning|ml
Deep learning
NLP|natural language processing
Computer vision
LLM|large language models|generative ai|genai
Data analysis|data analytics
Data visualization|data visualisation
Data cleaning|data wrangling
Dashboards|dashboard
ETL|data pipelines|data pipeline
Data warehouse|data warehousing
Statistics|statistical analysis
Hypothesis testing
A/B testing|a b testing|a b test|ab testing|split testing
Regression analysis
~Spark|apache spark|pyspark
Hadoop
Airflow|apache airflow
Snowflake
BigQuery
Jupyter|jupyter notebook
Pivot tables|pivot table
VLOOKUP|xlookup
SAP
Salesforce
Tally|tally erp
CRM
Digital marketing
Content writing
Social media marketing
Market research
Financial modelling|financial modeling
Accounting
GST
AutoCAD
SolidWorks
PLC
Embedded C
Arduino
IoT|internet of things
Cybersecurity|information security
OAuth|oauth2
JWT
Authentication
`;

const SOFT_SKILLS = `
Communication|communication skills|verbal communication|written communication
Teamwork|team player|collaboration|collaborative
Problem solving|problem solver|analytical skills|analytical thinking
Leadership
Time management
Adaptability
Attention to detail
Critical thinking
Stakeholder management|stakeholders
Presentation skills
Ownership
`;

export interface TaxonomyEntry {
  name: string;
  type: SkillType;
  /** Every spelling, stemmed and tokenised, including the name itself. */
  keys: string[];
  /** Keys that only count when the text has this exact written form. */
  exactCase: Map<string, string>;
}

function parse(block: string, type: SkillType): TaxonomyEntry[] {
  return block
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const spellings = line.split("|").map((s) => s.trim());
      const name = spellings[0].replace(/^~/, "");
      const keys: string[] = [];
      const exactCase = new Map<string, string>();
      for (const spelling of spellings) {
        const written = spelling.replace(/^~/, "");
        const tokens = tokenize(written);
        if (tokens.length === 0) continue;
        const key = tokens.join(" ");
        if (!keys.includes(key)) keys.push(key);
        if (spelling.startsWith("~")) exactCase.set(key, written);
        // "Power BI" is also written "PowerBI": accept the joined form too.
        if (tokens.length > 1 && !spelling.startsWith("~")) {
          const joined = tokens.join("");
          if (!keys.includes(joined)) keys.push(joined);
        }
      }
      return { name, type, keys, exactCase };
    });
}

export const TAXONOMY: TaxonomyEntry[] = [
  ...parse(HARD_SKILLS, "hard"),
  ...parse(SOFT_SKILLS, "soft"),
];

/** Longest spelling in tokens: how far ahead the scanner needs to look. */
export const MAX_KEY_TOKENS = TAXONOMY.reduce(
  (max, entry) =>
    Math.max(max, ...entry.keys.map((key) => key.split(" ").length)),
  1,
);

const KEY_INDEX: Map<string, TaxonomyEntry> = (() => {
  const index = new Map<string, TaxonomyEntry>();
  for (const entry of TAXONOMY) {
    for (const key of entry.keys) {
      // First definition wins, so a later joined form never steals a real name.
      if (!index.has(key)) index.set(key, entry);
    }
  }
  return index;
})();

export function findEntry(key: string): TaxonomyEntry | undefined {
  return KEY_INDEX.get(key);
}

export function isKnownKey(key: string): boolean {
  return KEY_INDEX.has(key);
}
