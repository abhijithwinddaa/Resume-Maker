/**
 * What job posts for freshers in India usually ask for, one short post per
 * role. They are written the way a real post is, so they go through the same
 * reader as a job description someone pastes.
 *
 * Checked in December 2026 against fresher posts on Naukri, Foundit, Indeed,
 * Internshala, Cutshort and company career pages. "or" means employers accept
 * either one. Keep a role out of this list until real posts back it up.
 */
export interface Role {
  id: string;
  label: string;
  post: string;
}

export const ROLES: Role[] = [
  {
    id: "software-engineer",
    label: "Software engineer",
    post: `Software Engineer
Requirements:
- Java or Python or C++ or JavaScript
- Data structures
- OOP
- SQL
- Git
Responsibilities:
- DBMS
- Operating systems or Computer networks
- Problem solving
- Communication
Nice to have:
- REST APIs
- Linux
- Unit testing`,
  },
  {
    id: "java-developer",
    label: "Java developer",
    post: `Java Developer
Requirements:
- OOP
- SQL
- Spring Boot or Spring
- MySQL or PostgreSQL or Oracle Database
Responsibilities:
- Hibernate
- REST APIs
- Git
- Problem solving
Nice to have:
- Data structures
- JUnit or Unit testing
- Microservices
- Postman`,
  },
  {
    id: "python-developer",
    label: "Python developer",
    post: `Python Developer
Requirements:
- Django or Flask or FastAPI
- SQL
- REST APIs
- Git
Responsibilities:
- MySQL or PostgreSQL or MongoDB
- OOP
- Problem solving
Nice to have:
- Data structures
- pandas
- Docker
- Unit testing or Pytest`,
  },
  {
    id: "web-developer",
    label: "Web developer (MERN)",
    post: `Web Developer
Requirements:
- JavaScript
- React
- Node.js
- MongoDB
- Express
- REST APIs
Responsibilities:
- HTML
- CSS
- Git
- Problem solving
Nice to have:
- TypeScript
- Redux
- Tailwind CSS or Bootstrap
- JWT or Authentication
- Postman`,
  },
  {
    id: "frontend-developer",
    label: "Frontend developer",
    post: `Frontend Developer
Requirements:
- HTML
- CSS
- JavaScript
- React or Angular or Vue
Responsibilities:
- Responsive design
- Git
- REST APIs
- TypeScript
- Problem solving
Nice to have:
- Tailwind CSS or Bootstrap
- Redux
- Figma
- Jest or Unit testing`,
  },
  {
    id: "data-analyst",
    label: "Data analyst",
    post: `Data Analyst
Requirements:
- SQL
- Excel
- Power BI or Tableau
Responsibilities:
- Python or R
- Data cleaning
- Data visualization or Dashboards
- Problem solving
- Attention to detail
Nice to have:
- Statistics
- pandas
- Pivot tables or VLOOKUP
- Communication`,
  },
  {
    id: "data-science",
    label: "Data science and ML",
    post: `Junior Data Scientist
Requirements:
- Python
- Machine learning
- pandas
- NumPy
- scikit-learn
Responsibilities:
- Statistics
- SQL
- Data visualization or Matplotlib or Seaborn
- Data cleaning
- Problem solving
Nice to have:
- TensorFlow or PyTorch
- Deep learning
- NLP or Computer vision
- Git`,
  },
  {
    id: "software-tester",
    label: "Software tester",
    post: `Software Tester
Requirements:
- Manual testing
- Test cases
- Jira
Responsibilities:
- SQL
- API testing or Postman
- Regression testing
- Attention to detail
- Communication
Nice to have:
- Selenium
- Java or Python
- Automation testing
- Agile`,
  },
  {
    id: "cloud-devops",
    label: "Cloud and DevOps",
    post: `DevOps Engineer
Requirements:
- Linux
- AWS or Azure or GCP
- Git
- Docker
- CI/CD or Jenkins or GitHub Actions
Responsibilities:
- Bash or Python
- Kubernetes
- Computer networks
- Problem solving
Nice to have:
- Terraform or Ansible
- Nginx`,
  },
  {
    id: "ui-ux-designer",
    label: "UI/UX designer",
    post: `Designer
Requirements:
- Figma
- UI/UX
- Wireframing
- Prototyping
Responsibilities:
- Responsive design
- Communication
- Attention to detail
Nice to have:
- Adobe XD or Photoshop or Illustrator
- HTML
- CSS`,
  },
];

export function findRole(id: string | null | undefined): Role | undefined {
  return ROLES.find((role) => role.id === id);
}
