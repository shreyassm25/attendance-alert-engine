export const DEPARTMENTS: string[] = [
  "Computer Science",
  "Information Science",
  "Artificial Intelligence & DS",
  "Electronics & Comm.",
  "Mechanical Engineering",
];

export const SEMESTERS: number[] = [1, 2, 3, 4, 5, 6, 7, 8];

export const SUBJECTS_BY_DEPARTMENT: Record<string, string[]> = {
  "Computer Science": [
    "Artificial Intelligence",
    "Database Management Systems",
    "Operating Systems",
    "Computer Networks",
  ],
  "Information Science": [
    "Software Engineering",
    "Web Technologies",
    "Cloud Computing",
    "Data Structures",
  ],
  "Artificial Intelligence & DS": [
    "Machine Learning",
    "Knowledge Representation",
    "Deep Learning",
    "Statistical Modeling",
  ],
  "Electronics & Comm.": [
    "Digital Signal Processing",
    "Embedded Systems",
    "VLSI Design",
    "Control Systems",
  ],
  "Mechanical Engineering": [
    "Thermodynamics",
    "Fluid Mechanics",
    "CAD & Manufacturing",
    "Strength of Materials",
  ],
};
