'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { hashPassword, generateId } = require('./auth');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function createInitialData() {
  const hostHash = hashPassword('host123');
  const studentHash = hashPassword('student123');

  const users = [
    {
      id: 'usr_host_1',
      name: 'Class Representative (You)',
      rollNo: '26CSEA00',
      email: 'host@csea.edu',
      passwordHash: hostHash,
      role: 'primary_host',
      createdAt: '2026-07-01T08:00:00.000Z'
    },
    {
      id: 'usr_stu_1',
      name: 'Arjun Nair',
      rollNo: '26CSEA01',
      email: 'arjun@csea.edu',
      passwordHash: studentHash,
      role: 'student',
      createdAt: '2026-07-02T09:00:00.000Z'
    },
    {
      id: 'usr_stu_2',
      name: 'Priya Sharma',
      rollNo: '26CSEA02',
      email: 'priya@csea.edu',
      passwordHash: studentHash,
      role: 'host',
      createdAt: '2026-07-02T09:05:00.000Z'
    },
    {
      id: 'usr_stu_3',
      name: 'Rohan Kulkarni',
      rollNo: '26CSEA03',
      email: 'rohan@csea.edu',
      passwordHash: studentHash,
      role: 'student',
      createdAt: '2026-07-02T09:10:00.000Z'
    },
    {
      id: 'usr_stu_4',
      name: 'Ananya Reddy',
      rollNo: '26CSEA04',
      email: 'ananya@csea.edu',
      passwordHash: studentHash,
      role: 'student',
      createdAt: '2026-07-02T09:15:00.000Z'
    },
    {
      id: 'usr_stu_5',
      name: 'Karthik Menon',
      rollNo: '26CSEA05',
      email: 'karthik@csea.edu',
      passwordHash: studentHash,
      role: 'student',
      createdAt: '2026-07-02T09:20:00.000Z'
    },
    {
      id: 'usr_stu_6',
      name: 'Sneha Verma',
      rollNo: '26CSEA06',
      email: 'sneha@csea.edu',
      passwordHash: studentHash,
      role: 'student',
      createdAt: '2026-07-02T09:25:00.000Z'
    },
    {
      id: 'usr_stu_7',
      name: 'Vikram Patel',
      rollNo: '26CSEA07',
      email: 'vikram@csea.edu',
      passwordHash: studentHash,
      role: 'student',
      createdAt: '2026-07-02T09:30:00.000Z'
    },
    {
      id: 'usr_stu_8',
      name: 'Meera Iyer',
      rollNo: '26CSEA08',
      email: 'meera@csea.edu',
      passwordHash: studentHash,
      role: 'student',
      createdAt: '2026-07-02T09:35:00.000Z'
    }
  ];

  // Subject IDs for Sem 2
  const subjects = [
    {
      id: 'sub_dsa',
      code: 'CS201',
      name: 'Data Structures & Algorithms',
      credits: 4,
      faculty: 'Dr. Ramesh Rao',
      classesTaken: 20,
      sections: [
        {
          id: 'sec_dsa_pyq',
          title: 'Previous Year Questions',
          type: 'pyq',
          items: [
            { id: 'itm_dsa_p1', title: '2025 End-Sem Question Paper (Set A)', detail: 'Stacks, Trees, Graphs & Sorting complexity', url: 'https://example.com/cs201-2025-endsem.pdf', date: '2025-05-12' },
            { id: 'itm_dsa_p2', title: '2024 Mid-Sem Solved Paper', detail: 'Linked lists, recursion & asymptotic bounds', url: 'https://example.com/cs201-2024-midsem.pdf', date: '2024-03-18' }
          ]
        },
        {
          id: 'sec_dsa_ct1',
          title: 'CT1',
          type: 'ct1',
          items: [
            { id: 'itm_dsa_c1', title: 'CT1 Syllabus & Weightage (20 Marks)', detail: 'Units 1–2: Time complexity, arrays, linked lists, stacks & queues', url: '', date: '2027-01-18' },
            { id: 'itm_dsa_c2', title: 'Practice Problem Sheet — Set 1', detail: '15 LeetCode-style dry-run questions', url: 'https://example.com/cs201-ct1-sheet.pdf', date: '2027-01-08' }
          ]
        },
        {
          id: 'sec_dsa_ct2',
          title: 'CT2',
          type: 'ct2',
          items: [
            { id: 'itm_dsa_c21', title: 'CT2 Syllabus (Trees & Graphs)', detail: 'BST, AVL rotations, BFS/DFS, Dijkstra shortest path', url: '', date: '2027-03-04' }
          ]
        },
        {
          id: 'sec_dsa_asg',
          title: 'Assignments',
          type: 'assignments',
          items: [
            { id: 'itm_dsa_a1', title: 'Assignment 1 — Expression Evaluator in C', detail: 'Convert infix to postfix and evaluate using array stack. Submit ZIP on LMS.', url: 'https://example.com/cs201-assign1.pdf', date: '2027-01-12' },
            { id: 'itm_dsa_a2', title: 'Assignment 2 — Doubly Linked List Playlist', detail: 'Implement undo/redo traversal and shuffle.', url: '', date: '2027-01-26' }
          ]
        }
      ]
    },
    {
      id: 'sub_dm',
      code: 'MA202',
      name: 'Discrete Mathematics',
      credits: 4,
      faculty: 'Prof. Lakshmi Narayanan',
      classesTaken: 16,
      sections: [
        {
          id: 'sec_dm_pyq',
          title: 'Previous Year Questions',
          type: 'pyq',
          items: [
            { id: 'itm_dm_p1', title: '2025 Discrete Math End-Sem Archive', detail: 'Logic, relations, lattices & combinatorics', url: 'https://example.com/ma202-2025.pdf', date: '2025-05-15' }
          ]
        },
        {
          id: 'sec_dm_ct1',
          title: 'CT1',
          type: 'ct1',
          items: [
            { id: 'itm_dm_c1', title: 'Propositional Logic & Proofs', detail: 'Truth tables, inference rules, mathematical induction', url: '', date: '2027-01-19' }
          ]
        },
        {
          id: 'sec_dm_ct2',
          title: 'CT2',
          type: 'ct2',
          items: [
            { id: 'itm_dm_c21', title: 'Graph Theory & Generating Functions', detail: 'Eulerian paths, planar graphs, recurrence relations', url: '', date: '2027-03-05' }
          ]
        },
        {
          id: 'sec_dm_asg',
          title: 'Assignments',
          type: 'assignments',
          items: [
            { id: 'itm_dm_a1', title: 'Tutorial Sheet 1 — Relations & Hasse Diagrams', detail: 'Solve problems 1–12 in tutorial notebook.', url: '', date: '2027-01-10' }
          ]
        }
      ]
    },
    {
      id: 'sub_dld',
      code: 'EC204',
      name: 'Digital Logic Design',
      credits: 3,
      faculty: 'Dr. Kavitha Sundaram',
      classesTaken: 15,
      sections: [
        {
          id: 'sec_dld_pyq',
          title: 'Previous Year Questions',
          type: 'pyq',
          items: [
            { id: 'itm_dld_p1', title: '2024–2025 K-Map & Flip-Flop Bank', detail: '30 curated simplification & sequential circuit problems', url: 'https://example.com/ec204-bank.pdf', date: '2025-04-28' }
          ]
        },
        {
          id: 'sec_dld_ct1',
          title: 'CT1',
          type: 'ct1',
          items: [
            { id: 'itm_dld_c1', title: 'Boolean Algebra & Combinational Circuits', detail: 'K-maps up to 5 variables, MUX, adders & decoders', url: '', date: '2027-01-20' }
          ]
        },
        {
          id: 'sec_dld_ct2',
          title: 'CT2',
          type: 'ct2',
          items: [
            { id: 'itm_dld_c21', title: 'Sequential Circuits & FSMs', detail: 'JK/D flip-flops, synchronous counters, Mealy/Moore machines', url: '', date: '2027-03-06' }
          ]
        },
        {
          id: 'sec_dld_asg',
          title: 'Assignments',
          type: 'assignments',
          items: [
            { id: 'itm_dld_a1', title: 'Logisim Lab Simulation — 4-bit ALU', detail: 'Upload .circ file before 11:59 PM', url: '', date: '2027-01-15' }
          ]
        }
      ]
    },
    {
      id: 'sub_oops',
      code: 'CS203',
      name: 'Object Oriented Programming',
      credits: 3,
      faculty: 'Prof. Nikhil Desai',
      classesTaken: 18,
      sections: [
        {
          id: 'sec_oops_pyq',
          title: 'Previous Year Questions',
          type: 'pyq',
          items: [
            { id: 'itm_oops_p1', title: '2025 OOP in Java Question Paper', detail: 'Polymorphism, exceptions, collections & threads', url: 'https://example.com/cs203-2025.pdf', date: '2025-05-19' }
          ]
        },
        {
          id: 'sec_oops_ct1',
          title: 'CT1',
          type: 'ct1',
          items: [
            { id: 'itm_oops_c1', title: 'CT1 Portion — Classes, Inheritance & Interfaces', detail: 'Covers Weeks 1–5 lectures + lab exercises', url: '', date: '2027-01-21' }
          ]
        },
        {
          id: 'sec_oops_ct2',
          title: 'CT2',
          type: 'ct2',
          items: [
            { id: 'itm_oops_c21', title: 'CT2 Portion — Generics, Streams & File I/O', detail: 'Focus on coding questions & UML mapping', url: '', date: '2027-03-08' }
          ]
        },
        {
          id: 'sec_oops_asg',
          title: 'Assignments',
          type: 'assignments',
          items: [
            { id: 'itm_oops_a1', title: 'Mini-Project Proposal — Library Manager', detail: 'Submit 1-page class diagram in PDF', url: '', date: '2027-01-14' }
          ]
        }
      ]
    },
    {
      id: 'sub_dsalab',
      code: 'CS205',
      name: 'DSA & OOP Integrated Lab',
      credits: 2,
      faculty: 'Dr. Ramesh Rao & Prof. Nikhil Desai',
      classesTaken: 10,
      sections: [
        {
          id: 'sec_lab_pyq',
          title: 'Previous Year Questions',
          type: 'pyq',
          items: [
            { id: 'itm_lab_p1', title: 'Lab Practical Viva Question List', detail: 'Frequently asked questions on pointers & JVM memory', url: '', date: '2025-05-22' }
          ]
        },
        {
          id: 'sec_lab_ct1',
          title: 'CT1',
          type: 'ct1',
          items: [
            { id: 'itm_lab_c1', title: 'Internal Practical Assessment 1', detail: 'Live coding + dry run (10 marks)', url: '', date: '2027-01-22' }
          ]
        },
        {
          id: 'sec_lab_ct2',
          title: 'CT2',
          type: 'ct2',
          items: [
            { id: 'itm_lab_c21', title: 'Internal Practical Assessment 2', detail: 'Trees/Graphs implementation in C/Java', url: '', date: '2027-03-10' }
          ]
        },
        {
          id: 'sec_lab_asg',
          title: 'Assignments',
          type: 'assignments',
          items: [
            { id: 'itm_lab_a1', title: 'Lab Record Experiments 1–5', detail: 'Get signatures during Thursday lab slot', url: '', date: '2027-01-16' }
          ]
        }
      ]
    }
  ];

  // Attendance sessions: generate realistic history for the seeded students
  const studentIds = users.filter((u) => u.role !== 'primary_host').map((u) => u.id);

  // Per-student target attendance profiles to clearly showcase VERY SAFE (>90%), QUITE SAFE (75-90%), and WARNING (<75%)
  const presentMatrix = {
    usr_stu_1: { sub_dsa: 19, sub_dm: 15, sub_dld: 14, sub_oops: 17, sub_dsalab: 10 }, // Arjun: ~94.9% VERY SAFE!!
    usr_stu_2: { sub_dsa: 17, sub_dm: 14, sub_dld: 13, sub_oops: 15, sub_dsalab: 9 },  // Priya: ~86.1% QUITE SAFE!
    usr_stu_3: { sub_dsa: 12, sub_dm: 11, sub_dld: 10, sub_oops: 13, sub_dsalab: 7 },  // Rohan: ~67.1% WARNING!!
    usr_stu_4: { sub_dsa: 16, sub_dm: 13, sub_dld: 12, sub_oops: 15, sub_dsalab: 8 },  // Ananya: ~81.0% QUITE SAFE!
    usr_stu_5: { sub_dsa: 19, sub_dm: 16, sub_dld: 14, sub_oops: 18, sub_dsalab: 10 }, // Karthik: ~97.5% VERY SAFE!!
    usr_stu_6: { sub_dsa: 13, sub_dm: 12, sub_dld: 10, sub_oops: 14, sub_dsalab: 8 },  // Sneha: ~72.2% WARNING!!
    usr_stu_7: { sub_dsa: 17, sub_dm: 13, sub_dld: 12, sub_oops: 14, sub_dsalab: 9 },  // Vikram: ~82.3% QUITE SAFE!
    usr_stu_8: { sub_dsa: 18, sub_dm: 15, sub_dld: 14, sub_oops: 16, sub_dsalab: 9 }   // Meera: ~91.1% VERY SAFE!!
  };

  const attendanceSessions = [];
  const startDate = new Date('2026-12-01T00:00:00.000Z');
  subjects.forEach((sub, sIdx) => {
    for (let i = 0; i < sub.classesTaken; i++) {
      const d = new Date(startDate.getTime() + (i + sIdx) * 86400000);
      const dateStr = d.toISOString().slice(0, 10);
      const records = {};
      studentIds.forEach((sid) => {
        const target = presentMatrix[sid][sub.id] ?? sub.classesTaken;
        // Mark first `target` classes present, rest absent (spread nicely)
        const absentCount = sub.classesTaken - target;
        const isAbsent = i >= sub.classesTaken - absentCount;
        records[sid] = isAbsent ? 'A' : 'P';
      });
      attendanceSessions.push({
        id: `att_${sub.id}_${i + 1}`,
        subjectId: sub.id,
        date: dateStr,
        topic: `Lecture ${i + 1}`,
        records,
        markedBy: 'usr_host_1',
        createdAt: d.toISOString()
      });
    }
  });

  // Marks averages & student marks (demonstrating all 4 feedback zones!)
  // Zones: >avg+2 GOOD TO GO!! | avg<m<=avg+2 intermittent zone | m===avg average zone | m<avg IMPROVE !!
  const marksAverages = {
    sub_dsa: { ct1: 14.0, ct2: 15.0, assignments: 8.0 },
    sub_dm: { ct1: 13.5, ct2: 14.0, assignments: 8.5 },
    sub_dld: { ct1: 15.0, ct2: 14.5, assignments: 8.0 },
    sub_oops: { ct1: 16.0, ct2: 15.5, assignments: 9.0 },
    sub_dsalab: { ct1: 8.0, ct2: 8.5, assignments: 9.0 }
  };

  const studentMarks = {
    usr_stu_1: {
      sub_dsa: { ct1: 17.5, ct2: 18.0, assignments: 9.5 }, // GOOD TO GO!!
      sub_dm: { ct1: 15.0, ct2: 15.5, assignments: 9.0 },  // Intermittent zone (+1.5)
      sub_dld: { ct1: 15.0, ct2: 16.0, assignments: 8.0 }, // Average zone (=== avg on ct1)
      sub_oops: { ct1: 14.5, ct2: 17.0, assignments: 9.0 }, // IMPROVE !! on ct1
      sub_dsalab: { ct1: 9.0, ct2: 9.5, assignments: 9.5 }
    },
    usr_stu_2: {
      sub_dsa: { ct1: 15.5, ct2: 16.0, assignments: 8.5 },
      sub_dm: { ct1: 16.0, ct2: 15.0, assignments: 9.0 },
      sub_dld: { ct1: 17.5, ct2: 16.5, assignments: 9.0 },
      sub_oops: { ct1: 16.0, ct2: 16.0, assignments: 9.5 },
      sub_dsalab: { ct1: 8.5, ct2: 9.0, assignments: 9.5 }
    },
    usr_stu_3: {
      sub_dsa: { ct1: 11.0, ct2: 12.5, assignments: 7.0 },
      sub_dm: { ct1: 10.5, ct2: 12.0, assignments: 7.5 },
      sub_dld: { ct1: 13.0, ct2: 13.0, assignments: 7.5 },
      sub_oops: { ct1: 13.5, ct2: 14.0, assignments: 8.0 },
      sub_dsalab: { ct1: 7.0, ct2: 7.5, assignments: 8.0 }
    },
    usr_stu_4: {
      sub_dsa: { ct1: 14.0, ct2: 15.5, assignments: 8.5 },
      sub_dm: { ct1: 14.5, ct2: 16.5, assignments: 9.0 },
      sub_dld: { ct1: 16.0, ct2: 15.0, assignments: 8.5 },
      sub_oops: { ct1: 18.5, ct2: 17.5, assignments: 9.5 },
      sub_dsalab: { ct1: 8.5, ct2: 8.5, assignments: 9.0 }
    }
  };

  const sem2 = {
    id: 'sem_2',
    slug: 'sem-2',
    number: 2,
    title: 'Semester 2',
    subtitle: 'Spring 2027 · Core Computing Foundations',
    createdBy: 'usr_host_1',
    createdAt: '2026-12-01T08:00:00.000Z',
    announcements: [
      {
        id: 'ann_1',
        title: 'CT1 Schedule Released for CSE A (Jan 18–22)',
        body: 'Class Test 1 will run from 9:30 AM to 10:30 AM in Block B, Room 204. Detailed syllabus and practice sheets are uploaded inside each subject dropdown below.',
        priority: 'urgent',
        pinned: true,
        authorName: 'Class Representative (You)',
        authorId: 'usr_host_1',
        createdAt: '2026-12-27T10:30:00.000Z'
      },
      {
        id: 'ann_2',
        title: 'DSA Assignment 1 Submission Reminder',
        body: 'Upload your C source code and dry-run screenshots for the Expression Evaluator assignment on the LMS before Jan 12, 11:59 PM. Late submissions attract a 10% deduction.',
        priority: 'normal',
        pinned: false,
        authorName: 'Priya Sharma',
        authorId: 'usr_stu_2',
        createdAt: '2026-12-26T15:15:00.000Z'
      },
      {
        id: 'ann_3',
        title: 'DLD Lab Batch Split Updated',
        body: 'Roll numbers 26CSEA01–26CSEA04 attend Tuesday Lab Batch A; remaining students attend Thursday afternoon. Check the Quick Links section on Overview for the full lab roster.',
        priority: 'info',
        pinned: false,
        authorName: 'Class Representative (You)',
        authorId: 'usr_host_1',
        createdAt: '2026-12-24T09:00:00.000Z'
      }
    ],
    events: [
      {
        id: 'evt_1',
        title: 'Git & Open Source Bootcamp',
        date: '2027-01-09',
        time: '02:00 PM – 04:30 PM',
        venue: 'Seminar Hall 2',
        category: 'Workshop',
        description: 'Hands-on session covering branching, pull requests, and CI basics for 2026–2030 batch.'
      },
      {
        id: 'evt_2',
        title: 'CT1 Examination Week',
        date: '2027-01-18',
        time: '09:30 AM – 10:30 AM',
        venue: 'Block B · Room 204',
        category: 'Exam',
        description: 'All 4 theory papers and integrated lab assessment.'
      },
      {
        id: 'evt_3',
        title: 'CodeSprint Intra-Class Hackathon',
        date: '2027-02-06',
        time: '09:00 AM – 06:00 PM',
        venue: 'Innovation Lab 3',
        category: 'Hackathon',
        description: 'Teams of 3 build full-stack prototypes solving campus problems.'
      }
    ],
    timetable: {
      days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      slots: ['09:00–09:50', '10:00–10:50', '11:10–12:00', '12:10–01:00', '02:00–02:50', '03:00–03:50'],
      grid: {
        Monday: [
          { subject: 'DSA', room: 'B-204', faculty: 'Dr. Ramesh' },
          { subject: 'Discrete Math', room: 'B-204', faculty: 'Prof. Lakshmi' },
          { subject: 'DLD', room: 'B-204', faculty: 'Dr. Kavitha' },
          { subject: 'OOP (Java)', room: 'B-204', faculty: 'Prof. Nikhil' },
          { subject: 'DSA Lab', room: 'Lab-2', faculty: 'Dr. Ramesh' },
          { subject: 'DSA Lab', room: 'Lab-2', faculty: 'Dr. Ramesh' }
        ],
        Tuesday: [
          { subject: 'OOP (Java)', room: 'B-204', faculty: 'Prof. Nikhil' },
          { subject: 'DSA', room: 'B-204', faculty: 'Dr. Ramesh' },
          { subject: 'Discrete Math', room: 'B-204', faculty: 'Prof. Lakshmi' },
          { subject: 'Library / Self', room: 'Central Lib', faculty: '—' },
          { subject: 'DLD Lab', room: 'EC-Lab 1', faculty: 'Dr. Kavitha' },
          { subject: 'DLD Lab', room: 'EC-Lab 1', faculty: 'Dr. Kavitha' }
        ],
        Wednesday: [
          { subject: 'Discrete Math', room: 'B-204', faculty: 'Prof. Lakshmi' },
          { subject: 'DLD', room: 'B-204', faculty: 'Dr. Kavitha' },
          { subject: 'DSA', room: 'B-204', faculty: 'Dr. Ramesh' },
          { subject: 'OOP (Java)', room: 'B-204', faculty: 'Prof. Nikhil' },
          { subject: 'Tutorial (DM)', room: 'B-204', faculty: 'Prof. Lakshmi' },
          { subject: 'Sports / Club', room: 'Ground', faculty: '—' }
        ],
        Thursday: [
          { subject: 'DLD', room: 'B-204', faculty: 'Dr. Kavitha' },
          { subject: 'DSA', room: 'B-204', faculty: 'Dr. Ramesh' },
          { subject: 'OOP (Java)', room: 'B-204', faculty: 'Prof. Nikhil' },
          { subject: 'Discrete Math', room: 'B-204', faculty: 'Prof. Lakshmi' },
          { subject: 'OOP Lab', room: 'Lab-3', faculty: 'Prof. Nikhil' },
          { subject: 'OOP Lab', room: 'Lab-3', faculty: 'Prof. Nikhil' }
        ],
        Friday: [
          { subject: 'DSA', room: 'B-204', faculty: 'Dr. Ramesh' },
          { subject: 'OOP (Java)', room: 'B-204', faculty: 'Prof. Nikhil' },
          { subject: 'DLD', room: 'B-204', faculty: 'Dr. Kavitha' },
          { subject: 'Mentoring Hour', room: 'B-204', faculty: 'Advisor' },
          { subject: 'Seminar / Prep', room: 'SH-2', faculty: 'CSE Dept' },
          { subject: 'Free Period', room: '—', faculty: '—' }
        ]
      }
    },
    subjects,
    customColumns: [],
    marksAverages,
    studentMarks,
    attendanceSessions
  };

  const quickLinks = [
    { id: 'ql_1', title: 'University LMS Portal', url: 'https://lms.example.edu', category: 'Academics', description: 'Lecture slides & assignment uploads' },
    { id: 'ql_2', title: 'CSE A 2026–2030 GitHub Org', url: 'https://github.com', category: 'Code', description: 'Lab repos & collaborative notes' },
    { id: 'ql_3', title: 'Academic Calendar 2026–27', url: 'https://example.edu/calendar', category: 'Schedule', description: 'Holidays, exams & registration dates' },
    { id: 'ql_4', title: 'Previous Year Question Vault', url: 'https://example.edu/pyq', category: 'Exams', description: 'Centralized archive from 2021–2025' },
    { id: 'ql_5', title: 'Student Fee & Exam Portal', url: 'https://portal.example.edu', category: 'Admin', description: 'Hall tickets & semester transcripts' }
  ];

  const notifications = [
    {
      id: 'ntf_1',
      recipientId: 'usr_stu_3',
      type: 'attendance_warning',
      title: 'Attendance WARNING!! (Below 75%)',
      message: 'Your overall attendance in Semester 2 is 67.1% (below the 75% safety threshold). Attend upcoming classes to recover.',
      readBy: [],
      createdAt: '2026-12-28T06:00:00.000Z'
    },
    {
      id: 'ntf_2',
      recipientId: 'usr_stu_6',
      type: 'attendance_warning',
      title: 'Attendance WARNING!! (Below 75%)',
      message: 'Your overall attendance in Semester 2 is 72.2% (below the 75% safety threshold). Please attend the next lectures.',
      readBy: [],
      createdAt: '2026-12-28T06:05:00.000Z'
    },
    {
      id: 'ntf_3',
      recipientId: 'all',
      type: 'announcement',
      title: 'New Announcement: CT1 Schedule Released',
      message: 'CT1 runs Jan 18–22 in Block B, Room 204. Check Semester 2 for syllabus & practice sheets.',
      readBy: [],
      createdAt: '2026-12-27T10:30:00.000Z'
    },
    {
      id: 'ntf_4',
      recipientId: 'usr_stu_2',
      type: 'role_change',
      title: 'You were promoted to Host (Admin)',
      message: 'Class Representative promoted you to Co-Host for CSE A · Batch 2026–2030.',
      readBy: [],
      createdAt: '2026-12-25T12:00:00.000Z'
    }
  ];

  const activityLog = [
    { id: 'act_1', actorName: 'Class Representative (You)', action: 'Published CT1 schedule announcement in Semester 2', createdAt: '2026-12-27T10:30:00.000Z' },
    { id: 'act_2', actorName: 'Class Representative (You)', action: 'Promoted Priya Sharma (26CSEA02) to Host', createdAt: '2026-12-25T12:00:00.000Z' },
    { id: 'act_3', actorName: 'Priya Sharma', action: 'Updated Quick Links on Overview page', createdAt: '2026-12-26T15:20:00.000Z' }
  ];

  return {
    meta: {
      className: 'CSE A',
      batch: '2026–2030',
      department: 'Computer Science & Engineering',
      institution: 'Institute Class Portal',
      activeSemesterSlug: 'sem-2',
      sessionSecret: crypto.randomBytes(32).toString('hex'),
      updatedAt: new Date().toISOString()
    },
    users,
    semesters: [sem2],
    quickLinks,
    notifications,
    activityLog
  };
}

let dbCache = null;

function loadDB() {
  ensureDataDir();
  if (dbCache) return dbCache;
  if (!fs.existsSync(DB_PATH)) {
    dbCache = createInitialData();
    saveDB(dbCache);
    return dbCache;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  dbCache = JSON.parse(raw);
  return dbCache;
}

function saveDB(data) {
  ensureDataDir();
  data.meta.updatedAt = new Date().toISOString();
  const tmpPath = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
  dbCache = data;
}

function addActivity(db, actorName, action) {
  db.activityLog.unshift({
    id: generateId('act'),
    actorName,
    action,
    createdAt: new Date().toISOString()
  });
  if (db.activityLog.length > 100) {
    db.activityLog = db.activityLog.slice(0, 100);
  }
}

function createEmptySemester(number, title, subtitle, actorId) {
  const num = Number(number);
  const slug = `sem-${num}`;
  const defaultTitle = title && title.trim() ? title.trim() : `Semester ${num}`;
  return {
    id: generateId(`sem${num}`),
    slug,
    number: num,
    title: defaultTitle,
    subtitle: subtitle && subtitle.trim() ? subtitle.trim() : `CSE A · Batch 2026–2030`,
    createdBy: actorId,
    createdAt: new Date().toISOString(),
    announcements: [],
    events: [],
    timetable: {
      days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      slots: ['09:00–09:50', '10:00–10:50', '11:10–12:00', '12:10–01:00', '02:00–02:50', '03:00–03:50'],
      grid: {
        Monday: Array(6).fill({ subject: '', room: '', faculty: '' }).map((x) => ({ ...x })),
        Tuesday: Array(6).fill({ subject: '', room: '', faculty: '' }).map((x) => ({ ...x })),
        Wednesday: Array(6).fill({ subject: '', room: '', faculty: '' }).map((x) => ({ ...x })),
        Thursday: Array(6).fill({ subject: '', room: '', faculty: '' }).map((x) => ({ ...x })),
        Friday: Array(6).fill({ subject: '', room: '', faculty: '' }).map((x) => ({ ...x }))
      }
    },
    subjects: [],
    customColumns: [],
    marksAverages: {},
    studentMarks: {},
    attendanceSessions: []
  };
}

function computeAttendanceStats(sem, studentId) {
  const subjectStats = [];
  let totalHeld = 0;
  let totalAttended = 0;

  for (const sub of sem.subjects) {
    const allSubSessions = (sem.attendanceSessions || []).filter((s) => s.subjectId === sub.id);
    // Only count sessions where this student was present/absent in records,
    // so newly signed-up students aren't penalized as 0% for classes held before they joined.
    const studentSessions = allSubSessions.filter(
      (s) => s.records && Object.prototype.hasOwnProperty.call(s.records, studentId)
    );
    const held = studentSessions.length;
    let attended = 0;
    studentSessions.forEach((s) => {
      if (s.records[studentId] === 'P') {
        attended += 1;
      }
    });
    const percentage = held > 0 ? Math.round((attended / held) * 1000) / 10 : 100;
    totalHeld += held;
    totalAttended += attended;
    subjectStats.push({
      subjectId: sub.id,
      code: sub.code,
      name: sub.name,
      credits: sub.credits,
      held,
      attended,
      percentage,
      status: getAttendanceStatus(percentage)
    });
  }

  const overallPercentage = totalHeld > 0 ? Math.round((totalAttended / totalHeld) * 1000) / 10 : 100;
  return {
    studentId,
    totalHeld,
    totalAttended,
    overallPercentage,
    status: getAttendanceStatus(overallPercentage),
    subjects: subjectStats
  };
}

function getAttendanceStatus(pct) {
  if (pct > 90) return { key: 'very_safe', label: 'VERY SAFE!!', color: 'shining-green' };
  if (pct >= 75) return { key: 'quite_safe', label: 'QUITE SAFE!', color: 'neon-green' };
  return { key: 'warning', label: 'WARNING!!', color: 'danger-red' };
}

function evaluateMarks(marks, avg) {
  if (marks === null || marks === undefined || marks === '' || Number.isNaN(Number(marks))) {
    return { key: 'pending', label: 'Not uploaded', color: 'neutral' };
  }
  if (avg === null || avg === undefined || avg === '' || Number.isNaN(Number(avg))) {
    return { key: 'no_avg', label: 'Avg pending', color: 'neutral' };
  }
  const m = Number(marks);
  const a = Number(avg);
  if (m > a + 2) {
    return { key: 'good', label: 'GOOD TO GO!!', color: 'green', diff: +(m - a).toFixed(2) };
  }
  if (m > a && m <= a + 2) {
    return { key: 'intermittent', label: 'You are in an intermittent zone', color: 'amber', diff: +(m - a).toFixed(2) };
  }
  if (m === a) {
    return { key: 'average', label: 'You are in the average zone', color: 'slight-red', diff: 0 };
  }
  return { key: 'improve', label: 'IMPROVE !!', color: 'dark-red', diff: +(m - a).toFixed(2) };
}

module.exports = {
  loadDB,
  saveDB,
  addActivity,
  createEmptySemester,
  computeAttendanceStats,
  getAttendanceStatus,
  evaluateMarks,
  DB_PATH
};
