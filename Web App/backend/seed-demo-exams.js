const sql = require('mssql');
require('dotenv').config();
const { connectDB, getPool } = require('./utils/db');

const exams = [
  {
    name: 'DBMS Fundamentals Exam',
    courseName: 'Relational Databases with SQL Server',
    questions: [
      { text: 'What is the main purpose of a primary key?', type: 'MCQ', answer: 'Uniquely identify each row', choices: ['Uniquely identify each row', 'Sort every table automatically', 'Store multiple values in one cell', 'Encrypt the database'], level: 'Easy' },
      { text: 'Which SQL statement retrieves rows from a table?', type: 'MCQ', answer: 'SELECT', choices: ['SELECT', 'INSERT', 'UPDATE', 'DROP'], level: 'Easy' },
      { text: 'What does a foreign key help enforce?', type: 'MCQ', answer: 'A relationship between tables', choices: ['A relationship between tables', 'A fixed row order', 'A backup schedule', 'A column data type'], level: 'Easy' },
      { text: 'Which normal form first removes repeating groups?', type: 'MCQ', answer: 'First normal form (1NF)', choices: ['First normal form (1NF)', 'Second normal form (2NF)', 'Third normal form (3NF)', 'Boyce-Codd normal form'], level: 'Medium' },
      { text: 'In ACID, what does atomicity mean?', type: 'MCQ', answer: 'A transaction succeeds completely or is rolled back', choices: ['A transaction succeeds completely or is rolled back', 'Every query runs at the same speed', 'Data is always stored in alphabetical order', 'A database can only have one user'], level: 'Medium' },
      { text: 'Which SQL command belongs to DDL?', type: 'MCQ', answer: 'CREATE TABLE', choices: ['CREATE TABLE', 'SELECT', 'INSERT', 'COMMIT'], level: 'Easy' },
      { text: 'Why is an index commonly added to a database column?', type: 'MCQ', answer: 'To speed up searches and lookups', choices: ['To speed up searches and lookups', 'To prevent all updates', 'To replace the primary key', 'To store a second copy of every row'], level: 'Medium' },
      { text: 'What is a database view?', type: 'MCQ', answer: 'A virtual table defined by a query', choices: ['A virtual table defined by a query', 'A physical backup file', 'A type of database user', 'A transaction log'], level: 'Medium' },
      { text: 'A primary key column may contain NULL values.', type: 'True/False', answer: 'F', level: 'Easy' },
      { text: 'Normalization can reduce unnecessary data duplication.', type: 'True/False', answer: 'T', level: 'Easy' }
    ]
  },
  {
    name: 'Python Programming Fundamentals Exam',
    courseName: 'Data Analysis with Python',
    questions: [
      { text: 'Which keyword begins a function definition in Python?', type: 'MCQ', answer: 'def', choices: ['def', 'function', 'fun', 'define'], level: 'Easy' },
      { text: 'What does len([1, 2, 3]) return?', type: 'MCQ', answer: '3', choices: ['2', '3', '4', 'An error'], level: 'Easy' },
      { text: 'Which built-in collection is immutable?', type: 'MCQ', answer: 'Tuple', choices: ['List', 'Dictionary', 'Set', 'Tuple'], level: 'Easy' },
      { text: 'Which operator raises a number to a power?', type: 'MCQ', answer: '**', choices: ['^', '**', '//', '%%'], level: 'Easy' },
      { text: 'What values are produced by range(3)?', type: 'MCQ', answer: '0, 1, 2', choices: ['0, 1, 2', '1, 2, 3', '0, 1, 2, 3', '3 only'], level: 'Medium' },
      { text: 'Which keyword introduces an exception handler?', type: 'MCQ', answer: 'except', choices: ['catch', 'except', 'handle', 'error'], level: 'Medium' },
      { text: 'What is bool([]) in Python?', type: 'MCQ', answer: 'False', choices: ['True', 'False', 'None', 'An error'], level: 'Medium' },
      { text: 'How do you access a value in a dictionary?', type: 'MCQ', answer: 'By its key', choices: ['By its key', 'Only by its row number', 'By its data type', 'By calling append()'], level: 'Easy' },
      { text: 'Python lists can be changed after they are created.', type: 'True/False', answer: 'T', level: 'Easy' },
      { text: 'Python distinguishes between uppercase and lowercase names.', type: 'True/False', answer: 'T', level: 'Easy' }
    ]
  }
];

async function seedDemoExams() {
  await connectDB();
  const pool = getPool();
  const transaction = pool.transaction();

  try {
    await transaction.begin();

    const demoStudent = await transaction.request()
      .input('Username', sql.NVarChar(100), 'amarsh')
      .query(`
        SELECT TOP (1) s.Branch_ID
        FROM dbo.Users u
        INNER JOIN dbo.Student s ON s.SSN = u.SSN
        WHERE u.Username = @Username
      `);

    const branchId = demoStudent.recordset[0]?.Branch_ID;
    if (!branchId) throw new Error('Create the amarsh demo student before seeding demo exams.');

    let nextExamId = (await transaction.request().query(
      'SELECT ISNULL(MAX(Exam_ID), 0) + 1 AS nextId FROM dbo.Exam WITH (UPDLOCK, HOLDLOCK)'
    )).recordset[0].nextId;
    let nextQuestionId = (await transaction.request().query(
      'SELECT ISNULL(MAX(Question_ID), 0) + 1 AS nextId FROM dbo.Question WITH (UPDLOCK, HOLDLOCK)'
    )).recordset[0].nextId;
    let nextChoicesId = (await transaction.request().query(
      'SELECT ISNULL(MAX(Choices_ID), 0) + 1 AS nextId FROM dbo.Choices WITH (UPDLOCK, HOLDLOCK)'
    )).recordset[0].nextId;

    for (const exam of exams) {
      const existing = await transaction.request()
        .input('ExamName', sql.NVarChar(100), exam.name)
        .query('SELECT Exam_ID FROM dbo.Exam WHERE Exam_Name = @ExamName');
      if (existing.recordset.length) {
        console.log(`Already present: ${exam.name}`);
        continue;
      }

      const course = await transaction.request()
        .input('CourseName', sql.NVarChar(200), exam.courseName)
        .query('SELECT TOP (1) Course_ID FROM dbo.Course WHERE Course_Name = @CourseName');
      const courseId = course.recordset[0]?.Course_ID;
      if (!courseId) throw new Error(`Course not found: ${exam.courseName}`);

      const examId = nextExamId++;
      const totalMarks = exam.questions.reduce((sum, question) => sum + (question.marks || 10), 0);
      await transaction.request()
        .input('ExamId', sql.Int, examId)
        .input('ExamName', sql.NVarChar(100), exam.name)
        .input('TotalMarks', sql.Int, totalMarks)
        .input('BranchId', sql.Int, branchId)
        .query(`
          INSERT INTO dbo.Exam (Exam_ID, Exam_Name, Exam_Total_Marks, Exam_Start_date, Exam_End_date, Branch_ID)
          VALUES (@ExamId, @ExamName, @TotalMarks, DATEADD(MINUTE, -5, GETDATE()), DATEADD(DAY, 7, GETDATE()), @BranchId)
        `);
      await transaction.request()
        .input('ExamId', sql.Int, examId)
        .input('CourseId', sql.Int, courseId)
        .query('INSERT INTO dbo.Exam_Course (Exam_ID, Course_ID) VALUES (@ExamId, @CourseId)');

      for (const question of exam.questions) {
        const questionId = nextQuestionId++;
        const marks = question.marks || 10;
        await transaction.request()
          .input('QuestionId', sql.Int, questionId)
          .input('QuestionText', sql.NVarChar(500), question.text)
          .input('QuestionType', sql.NVarChar(30), question.type)
          .input('QuestionMarks', sql.Int, marks)
          .input('QuestionLevel', sql.NVarChar(20), question.level)
          .input('CourseId', sql.Int, courseId)
          .query(`
            INSERT INTO dbo.Question (Question_ID, Question_Text, type, Question_Mark, level, Course_ID)
            VALUES (@QuestionId, @QuestionText, @QuestionType, @QuestionMarks, @QuestionLevel, @CourseId)
          `);
        await transaction.request()
          .input('ExamId', sql.Int, examId)
          .input('QuestionId', sql.Int, questionId)
          .query('INSERT INTO dbo.Exam_Question (Exam_ID, Question_ID) VALUES (@ExamId, @QuestionId)');

        const choicesId = nextChoicesId++;
        await transaction.request()
          .input('ChoicesId', sql.Int, choicesId)
          .input('Answer', sql.NVarChar(100), question.answer)
          .input('QuestionId', sql.Int, questionId)
          .query('INSERT INTO dbo.Choices (Choices_ID, right_choice, Question_ID) VALUES (@ChoicesId, @Answer, @QuestionId)');

        for (const choice of question.choices || []) {
          await transaction.request()
            .input('ChoicesId', sql.Int, choicesId)
            .input('ChoiceText', sql.NVarChar(100), choice)
            .query('INSERT INTO dbo.Choice_Text (Choices_ID, Choice_Text) VALUES (@ChoicesId, @ChoiceText)');
        }
      }

      console.log(`Created ${exam.name} with ${exam.questions.length} questions.`);
    }

    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  } finally {
    await pool.close();
  }
}

seedDemoExams().catch(error => {
  console.error('Could not create demo exams:', error.message);
  process.exitCode = 1;
});
