import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.resolve(process.cwd(), '.env.local'));
loadEnvFile(path.resolve(process.cwd(), '.env'));

let dbUrl = process.env.DATABASE_URL;
if (dbUrl && dbUrl.includes('aws-0-ap-south-1.pooler.supabase.com') && !process.env.VERCEL) {
  dbUrl = dbUrl.replace('aws-0-ap-south-1.pooler.supabase.com', '3.111.105.85');
  if (!dbUrl.includes('sslmode=')) {
    dbUrl += '&sslmode=require';
  }
}

const prisma = new PrismaClient(
  dbUrl
    ? {
        datasources: {
          db: {
            url: dbUrl,
          },
        },
      }
    : undefined
);

const FIRST_NAMES_MALE = [
  'Juan', 'Jose', 'Mark', 'Carlo', 'Angelo', 'Miguel', 'Rafael', 'Paolo', 'Gabriel', 'Christian',
  'Daniel', 'Joshua', 'Kenneth', 'Francis', 'Adrian', 'Jericho', 'Vincent', 'Ramon', 'Eduardo', 'Marco',
];

const FIRST_NAMES_FEMALE = [
  'Maria', 'Ana', 'Teresa', 'Clarissa', 'Jasmine', 'Camille', 'Bianca', 'Patricia', 'Angelica', 'Nicole',
  'Michelle', 'Christine', 'Katrina', 'Lourdes', 'Marisol', 'Rosario', 'Elena', 'Beatriz', 'Andrea', 'Sofia',
];

const MIDDLE_NAMES = [
  'Santos', 'Reyes', 'Cruz', 'Bautista', 'Ocampo', 'Garcia', 'Mendoza', 'Torres', 'Flores', 'Rivera',
  'Gonzales', 'Ramos', 'Aquino', 'Castillo', 'Navarro', 'Salazar', 'Dela Rosa', 'Villanueva', 'Mercado', 'Castro',
];

const LAST_NAMES = [
  'Dela Cruz', 'Santos', 'Reyes', 'Garcia', 'Mendoza', 'Bautista', 'Ocampo', 'Flores', 'Rivera', 'Ramos',
  'Aquino', 'Castillo', 'Villanueva', 'Torres', 'Gonzales', 'Navarro', 'Salazar', 'Soriano', 'Panganiban', 'Tolentino',
  'Domingo', 'Evangelista', 'Macaraeg', 'Pangilinan', 'Manalo',
];

const STREETS = [
  'Lt. Artiaga St.',
  'J.V. Panganiban St.',
  'N. Domingo St.',
  'F. Manalo St.',
  'A. Luna St.',
  'Emilio Jacinto St.',
  'Pinaglabanan St.',
  'M.H. Del Pilar St.',
  'Concepcion St.',
  'San Isidro St.',
];

const PRECINCTS = [
  'PRECINCT-0041A',
  'PRECINCT-0042A',
  'PRECINCT-0042B',
  'PRECINCT-0043A',
  'PRECINCT-0043B',
  'PRECINCT-0044A',
  'PRECINCT-0045A',
  'PRECINCT-0046A',
];

const HOUSING_TYPES = [
  'Homeowner / Permanent Resident',
  'Tenant / Renter',
  'Living with Relatives / Family Member',
  'Homeowner / Permanent Resident',
  'Tenant / Renter',
];

const EMPLOYMENT_STATUSES = [
  'Employed',
  'Self-Employed',
  'Employed',
  'Student',
  'Unemployed',
  'OFW',
  'Retired',
];

const CIVIL_STATUSES = ['Single', 'Married', 'Single', 'Married', 'Widowed', 'Separated'];
const EDUCATION_LEVELS = ['High School', 'Vocational', 'College Graduate', 'College Level', 'Post-Graduate'];
const BLOOD_TYPES = ['O+', 'A+', 'B+', 'AB+', 'O-'];

async function main() {
  const TOTAL_TO_SEED = 200;
  console.log(`Seeding ${TOTAL_TO_SEED} Barangay Onse registered residents non-destructively...`);

  const hashedPassword = await bcrypt.hash('password123', 10);

  const userRows: Array<{
    name: string;
    email: string;
    password: string;
    role: string;
    phone: string;
    address: string;
    isVerified: boolean;
  }> = [];

  for (let i = 1; i <= TOTAL_TO_SEED; i++) {
    const isFemale = i % 2 === 0;
    const firstName = isFemale
      ? FIRST_NAMES_FEMALE[i % FIRST_NAMES_FEMALE.length]
      : FIRST_NAMES_MALE[i % FIRST_NAMES_MALE.length];
    const middleName = MIDDLE_NAMES[(i * 3) % MIDDLE_NAMES.length];
    const lastName = LAST_NAMES[(i * 7) % LAST_NAMES.length];
    const fullName = `${firstName} ${middleName} ${lastName}`;
    const email = `resident${String(i).padStart(3, '0')}@onse.ph`;
    const phone = `0917-600-${String(i).padStart(4, '0')}`;
    const houseNo = String(((i * 3) % 240) + 1);
    const street = STREETS[i % STREETS.length];
    const address = `${houseNo} ${street}, Barangay Onse, San Juan City`;

    userRows.push({
      name: fullName,
      email,
      password: hashedPassword,
      role: 'resident',
      phone,
      address,
      isVerified: true,
    });
  }

  const userInsertResult = await prisma.user.createMany({
    data: userRows,
    skipDuplicates: true,
  });

  const seededUsers = await prisma.user.findMany({
    where: {
      email: { in: userRows.map((u) => u.email) },
    },
    select: { id: true, email: true },
  });
  const emailToUserId = new Map<string, string>();
  for (const u of seededUsers) {
    if (u.email) emailToUserId.set(u.email, u.id);
  }

  const existingLinkedUserIds = new Set(
    (
      await prisma.barangayInhabitant.findMany({
        where: { userId: { in: Array.from(emailToUserId.values()) } },
        select: { userId: true },
      })
    )
      .map((r) => r.userId)
      .filter((id): id is string => Boolean(id))
  );

  const inhabitantRows = [];
  for (let i = 1; i <= TOTAL_TO_SEED; i++) {
    const email = `resident${String(i).padStart(3, '0')}@onse.ph`;
    const userId = emailToUserId.get(email) || null;
    if (userId && existingLinkedUserIds.has(userId)) {
      continue;
    }

    const isFemale = i % 2 === 0;
    const firstName = isFemale
      ? FIRST_NAMES_FEMALE[i % FIRST_NAMES_FEMALE.length]
      : FIRST_NAMES_MALE[i % FIRST_NAMES_MALE.length];
    const middleName = MIDDLE_NAMES[(i * 3) % MIDDLE_NAMES.length];
    const lastName = LAST_NAMES[(i * 7) % LAST_NAMES.length];

    const age = 18 + ((i * 5) % 59); // 18..76
    const birthYear = 2026 - age;
    const birthMonth = String((i % 12) + 1).padStart(2, '0');
    const birthDay = String(((i * 2) % 28) + 1).padStart(2, '0');
    const birthDate = new Date(`${birthYear}-${birthMonth}-${birthDay}T00:00:00Z`);

    const houseNumber = String(((i * 3) % 240) + 1);
    const street = STREETS[i % STREETS.length];
    const precinct = PRECINCTS[i % PRECINCTS.length];
    const housingType = HOUSING_TYPES[i % HOUSING_TYPES.length];
    const isHead = i % 3 === 1;
    const familyCount = (i % 5) + 1;
    const householdRole = `${isHead ? 'Head' : 'Member'} | ${housingType} | Family:${familyCount}`;

    const isSeniorCitizen = age >= 60;
    const employmentStatus = isSeniorCitizen
      ? i % 2 === 0
        ? 'Retired'
        : 'Self-Employed'
      : age <= 21
      ? 'Student'
      : EMPLOYMENT_STATUSES[i % EMPLOYMENT_STATUSES.length];

    const civilStatus = age < 22 ? 'Single' : CIVIL_STATUSES[i % CIVIL_STATUSES.length];
    const isRegisteredVoter = i % 10 < 7; // ~70% voters
    const isPwd = i % 19 === 0;
    const is4psBeneficiary = i % 11 === 0;
    const isSoloParent = i % 14 === 0;

    inhabitantRows.push({
      rbiNumber: `RBI-2026-${String(100 + i).padStart(5, '0')}`,
      firstName,
      middleName,
      lastName,
      birthDate,
      age,
      sex: isFemale ? 'Female' : 'Male',
      civilStatus,
      nationality: 'Filipino',
      religion: 'Roman Catholic',
      bloodType: BLOOD_TYPES[i % BLOOD_TYPES.length],
      houseNumber,
      street,
      precinct: isRegisteredVoter ? precinct : 'NON-VOTER',
      yearsOfResidency: Math.min(age, 1 + (i % 25)),
      householdRole,
      educationalAttainment: EDUCATION_LEVELS[i % EDUCATION_LEVELS.length],
      occupation:
        employmentStatus === 'Student'
          ? 'College / Senior High Student'
          : employmentStatus === 'Retired'
          ? 'Retired Citizen'
          : employmentStatus === 'Unemployed'
          ? 'Job Seeker'
          : 'Local Worker / Entrepreneur',
      employmentStatus,
      monthlyIncome:
        employmentStatus === 'Student' || employmentStatus === 'Unemployed'
          ? null
          : '₱15,000-₱25,000',
      isRegisteredVoter,
      isPwd,
      isSeniorCitizen,
      is4psBeneficiary,
      isSoloParent,
      status: 'ACTIVE',
      userId,
    });
  }

  const rbiInsertResult =
    inhabitantRows.length > 0
      ? await prisma.barangayInhabitant.createMany({
          data: inhabitantRows,
          skipDuplicates: true,
        })
      : { count: 0 };

  // Remove old Citizen Inquiries stat and update Order 4 to live count
  await prisma.barangayStatistic.deleteMany({
    where: {
      OR: [
        { label: { contains: 'Inquiries', mode: 'insensitive' } },
        { label: { contains: 'Registered in SmartOnse', mode: 'insensitive' } },
      ],
    },
  });

  const [totalActiveInhabitants, totalResidentUsers, totalVerifiedUsers] = await Promise.all([
    prisma.barangayInhabitant.count({ where: { status: 'ACTIVE' } }),
    prisma.user.count({ where: { role: 'resident' } }),
    prisma.user.count({ where: { role: 'resident', isVerified: true } }),
  ]);

  await prisma.barangayStatistic.create({
    data: {
      label: 'Registered in SmartOnse',
      value: totalActiveInhabitants.toLocaleString(),
      subtext: 'Active residents inside SmartOnse',
      icon: '✅',
      order: 4,
    },
  });

  console.log(`Users created: ${userInsertResult.count}`);
  console.log(`RBI inhabitants created: ${rbiInsertResult.count}`);
  console.log(`Total ACTIVE BarangayInhabitants in DB: ${totalActiveInhabitants}`);
  console.log(`Total resident Users in DB: ${totalResidentUsers} (Verified: ${totalVerifiedUsers})`);
}

main()
  .catch((err) => {
    console.error('Seed 200+ residents failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
