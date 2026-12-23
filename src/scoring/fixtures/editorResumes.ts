import { createEmptyResume, type ResumeData } from "../../types/resume.js";

/** Resumes from plainResumes.ts as the editor holds them, filled in by hand. */

const project = (title: string, techStack: string, bullets: string[]) => ({
  title,
  techStack,
  bullets,
  githubLink: "",
  liveLink: "",
});

export const WEAK_IN_EDITOR: ResumeData = {
  ...createEmptyResume(),
  contact: {
    name: "RAHUL VERMA",
    phone: "9876543210",
    email: "rahulverma2003@gmail.com",
    linkedin: "",
    github: "",
    portfolio: "",
  },
  summary:
    "To work in a reputed organization where I can utilize my skills and grow with the company.",
  education: [
    {
      university: "XYZ Institute of Technology",
      location: "",
      degree: "B.Tech in Computer Science",
      yearRange: "2021 - 2025",
      cgpa: "7.8 CGPA",
    },
  ],
  skills: [{ label: "", skills: "Java, Python, HTML, CSS, MS Excel, SQL" }],
  projects: [
    project("Library Management", "", ["Worked on a library website.", "Responsible for the database part."]),
    project("Hostel Complaint App", "", ["Made an app for complaints."]),
  ],
};

export const AVERAGE_IN_EDITOR: ResumeData = {
  ...createEmptyResume(),
  contact: {
    name: "Priya Nair",
    phone: "+91 98765 43210",
    email: "priya.nair@example.com",
    linkedin: "linkedin.com/in/priyanair",
    github: "",
    portfolio: "",
  },
  education: [
    {
      university: "ABC College of Engineering",
      location: "Pune",
      degree: "B.E. Information Technology",
      yearRange: "2021 – 2025",
      cgpa: "",
    },
  ],
  skills: [
    { label: "Languages", skills: "Python, SQL" },
    { label: "Tools", skills: "Microsoft Excel, Power BI, Jupyter Notebook" },
    { label: "Libraries", skills: "pandas, Matplotlib" },
  ],
  projects: [
    project("Sales Dashboard", "Power BI, Excel", [
      "Built a sales dashboard in Power BI from 12 months of store data, so the owner could see which products sold best in each city",
      "Cleaned 8,000 rows of messy data in Excel",
    ]),
    project("Attendance Analysis", "", ["Analysed class attendance", "Responsible for charts"]),
  ],
  certificates: [{ name: "Google Data Analytics Certificate", description: "Coursera", link: "" }],
};

export const STRONG_IN_EDITOR: ResumeData = {
  ...createEmptyResume(),
  contact: {
    name: "ARJUN MENON",
    phone: "+91 9123456780",
    email: "arjun@example.com",
    linkedin: "",
    github: "github.com/arjunmenon",
    portfolio: "",
  },
  summary: "Final-year student who builds web apps for real users on campus.",
  education: [
    { university: "DEF University", location: "", degree: "B.Tech Computer Science", yearRange: "2022 - 2026", cgpa: "" },
  ],
  experience: [
    {
      company: "Campus Labs",
      role: "Web Development Intern",
      location: "",
      dateRange: "May 2024 - Jul 2024",
      bullets: [
        "Built the event sign-up page in React and Node.js, used by 1,200 students in the first week",
        "Reduced page load time from 6 seconds to 2 by loading images only when needed",
        "Wrote REST APIs in Express for bookings and payments, with JWT login",
      ],
    },
  ],
  projects: [
    project("Mess Menu App", "React, Node.js, Express, MongoDB, Tailwind CSS", [
      "Built a mess menu app in JavaScript with React and MongoDB, used by 300 students in 2 hostels",
      "Added polls so students vote on the weekly menu, which cut food waste by about 15%",
      "Managed code with Git and reviewed changes from 3 teammates",
    ]),
  ],
  skills: [
    {
      label: "",
      skills: "JavaScript, TypeScript, HTML, CSS, React, Node.js, Express, MongoDB, Redux, Git, Postman",
    },
  ],
};
