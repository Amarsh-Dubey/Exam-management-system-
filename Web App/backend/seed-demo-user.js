const readline = require('readline');
const bcrypt = require('bcryptjs');
const sql = require('mssql');
require('dotenv').config();
const { connectDB, getPool } = require('./utils/db');

const username = 'amarsh';
const email = 'amarsh.demo@example.com';
const ssn = 99999999999999;

async function askForPassword() {
  if (process.env.DEMO_PASSWORD) return process.env.DEMO_PASSWORD;

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question('Enter the demo password (use 12345678): ', value => {
    rl.close();
    resolve(value);
  }));
}

async function seedDemoUser() {
  const password = await askForPassword();
  if (!password) throw new Error('A non-empty demo password is required.');

  await connectDB();
  const pool = getPool();
  const passwordHash = await bcrypt.hash(password, 10);
  const transaction = pool.transaction();

  try {
    await transaction.begin();
    const request = transaction.request();
    request.input('SSN', sql.BigInt, ssn);
    request.input('Username', username);
    request.input('Email', email);
    request.input('Password', passwordHash);

    await request.query(`
      IF COL_LENGTH('dbo.Users', 'SSN') IS NULL
        THROW 51000, 'Users table is not configured for this application. Run the backend migration first.', 1;
      IF COL_LENGTH('dbo.Student', 'SSN') IS NULL
        THROW 51001, 'Student table was not found. Create the project database first.', 1;
      IF EXISTS (SELECT 1 FROM dbo.Users WHERE Username = @Username AND SSN <> @SSN)
        THROW 51002, 'The username amarsh already belongs to a different account.', 1;
      IF EXISTS (SELECT 1 FROM dbo.Student WHERE SSN = @SSN AND (Fname <> 'Amarsh' OR Lname <> 'Demo'))
        THROW 51003, 'The demo SSN is already used by another student.', 1;

      IF NOT EXISTS (SELECT 1 FROM dbo.Student WHERE SSN = @SSN)
      BEGIN
        DECLARE @Track_ID INT, @Batch_ID INT, @Branch_ID INT, @Student_ID INT;
        SELECT TOP (1)
          @Track_ID = t.Track_ID,
          @Batch_ID = b.batch_ID,
          @Branch_ID = br.Branch_ID
        FROM dbo.Track t
        JOIN dbo.Batch b ON b.Program_ID = t.Program_ID
        CROSS JOIN dbo.Branch br
        ORDER BY t.Track_ID, b.batch_ID, br.Branch_ID;

        IF @Track_ID IS NULL OR @Batch_ID IS NULL OR @Branch_ID IS NULL
          THROW 51004, 'Add at least one program, batch, track, and branch before creating the demo student.', 1;

        SELECT @Student_ID = ISNULL(MAX(Student_ID), 0) + 1
        FROM dbo.Student WITH (UPDLOCK, HOLDLOCK);

        INSERT INTO dbo.Student
          (Student_ID, SSN, Fname, Lname, Email, Track_ID, Branch_ID, Batch_ID)
        VALUES
          (@Student_ID, @SSN, 'Amarsh', 'Demo', @Email, @Track_ID, @Branch_ID, @Batch_ID);
      END;

      IF EXISTS (SELECT 1 FROM dbo.Users WHERE Username = @Username)
        UPDATE dbo.Users
        SET Password = @Password, Email = @Email, Role = 'student'
        WHERE Username = @Username;
      ELSE IF EXISTS (SELECT 1 FROM dbo.Users WHERE SSN = @SSN)
        THROW 51005, 'The demo SSN already belongs to a different login.', 1;
      ELSE
        INSERT INTO dbo.Users (SSN, Email, Username, Password, Role)
        VALUES (@SSN, @Email, @Username, @Password, 'student');
    `);

    await transaction.commit();
    console.log(`Demo student account ready. Username: ${username}`);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

seedDemoUser().catch(error => {
  console.error('Could not create demo account:', error.message);
  process.exitCode = 1;
});
