/**
 * Development demo data: categories, books, borrowers and borrowings in every
 * status. Dates are relative to "today" so the dashboard always shows a
 * realistic mix (overdue, due soon, due today, pending, returned …).
 *
 * Runs only when the catalogue is empty, so it never touches real data.
 */
import { today } from '../../services/clock.js';
import { addDays } from '../../utils/dates.js';
import { logger } from '../../utils/logger.js';
import { withTransaction } from '../pool.js';

const CATEGORIES = ['روايات', 'أدب كلاسيكي', 'تاريخ وحضارة', 'فلسفة وفكر', 'شعر'];

const BOOKS = [
  {
    title: 'الأيام',
    author: 'طه حسين',
    category: 'أدب كلاسيكي',
    year: 1929,
    copies: 2,
    description: 'سيرة ذاتية يروي فيها الكاتب طفولته في صعيد مصر ورحلته إلى الأزهر ثم الجامعة، بأسلوب سردي مؤثر يجمع بين الحنين والنقد.',
  },
  {
    title: 'موسم الهجرة إلى الشمال',
    author: 'الطيب صالح',
    category: 'روايات',
    year: 1966,
    copies: 1,
    description: 'رواية عن لقاء الشرق بالغرب من خلال شخصية غامضة تعود إلى قرية سودانية صغيرة، وتطرح أسئلة الهوية والانتماء.',
  },
  {
    title: 'ثلاثية غرناطة',
    author: 'رضوى عاشور',
    category: 'روايات',
    year: 1994,
    copies: 1,
    description: 'ملحمة روائية تتبع أجيال عائلة أندلسية بعد سقوط غرناطة، وتصور صمود الناس أمام محو ذاكرتهم ولغتهم.',
  },
  {
    title: 'مقدمة ابن خلدون',
    author: 'عبد الرحمن بن خلدون',
    category: 'تاريخ وحضارة',
    year: 1377,
    copies: 2,
    description: 'عمل تأسيسي في فهم العمران البشري وقيام الدول وسقوطها، ويعد من أوائل المحاولات المنهجية لدراسة المجتمع والتاريخ.',
  },
  {
    title: 'كليلة ودمنة',
    author: 'عبد الله بن المقفع',
    category: 'أدب كلاسيكي',
    year: 750,
    copies: 1,
    description: 'حكايات على ألسنة الحيوان تحمل حكمًا في السياسة والأخلاق والصداقة، نقلها ابن المقفع إلى العربية بأسلوب بليغ.',
  },
  {
    title: 'حي بن يقظان',
    author: 'ابن طفيل',
    category: 'فلسفة وفكر',
    year: 1160,
    copies: 1,
    description: 'قصة فلسفية عن إنسان نشأ وحيدًا في جزيرة، يصل بالتأمل والعقل إلى أسئلة الوجود والمعرفة.',
  },
  {
    title: 'رجال في الشمس',
    author: 'غسان كنفاني',
    category: 'روايات',
    year: 1963,
    copies: 1,
    description: 'رواية قصيرة مكثفة عن ثلاثة رجال يبحثون عن حياة أفضل، وتتحول رحلتهم إلى رمز للمعاناة والصمت.',
  },
  {
    title: 'الأجنحة المتكسرة',
    author: 'جبران خليل جبران',
    category: 'روايات',
    year: 1912,
    copies: 1,
    description: 'قصة حب حزينة في بيروت مطلع القرن العشرين، يتأمل فيها جبران قيود المجتمع وحرية الروح.',
  },
  {
    title: 'طوق الحمامة',
    author: 'ابن حزم الأندلسي',
    category: 'أدب كلاسيكي',
    year: 1022,
    copies: 2,
    description: 'رسالة في المحبة وأحوالها وعلاماتها، تمزج بين التحليل النفسي والقصص والشعر من الأندلس.',
  },
  {
    title: 'ديوان المتنبي',
    author: 'أبو الطيب المتنبي',
    category: 'شعر',
    year: 965,
    copies: 3,
    description: 'مختارات من شعر المتنبي في الحكمة والفخر والوصف، من أكثر الدواوين حضورًا في الذاكرة العربية.',
  },
  {
    title: 'البخلاء',
    author: 'الجاحظ',
    category: 'أدب كلاسيكي',
    year: 850,
    copies: 1,
    description: 'نوادر وحكايات ساخرة عن البخل والبخلاء، يرسم فيها الجاحظ صورة حية لمجتمع عصره بروح فكاهية.',
  },
  {
    title: 'تهافت الفلاسفة',
    author: 'أبو حامد الغزالي',
    category: 'فلسفة وفكر',
    year: 1095,
    copies: 1,
    description: 'نقد منهجي لعدد من آراء الفلاسفة في عصره، أثار جدلًا فكريًا واسعًا استمر قرونًا.',
  },
];

const BORROWERS = [
  { name: 'سارة العتيبي', phone: '+966500000101', email: 'sara.demo@example.com' },
  { name: 'محمد القحطاني', phone: '+966500000102', email: 'mohammed.demo@example.com' },
  { name: 'نورة الشمري', phone: '+966500000103', email: 'noura.demo@example.com' },
  { name: 'عبدالله الحربي', phone: '+966500000104', email: 'abdullah.demo@example.com' },
  { name: 'ريم الدوسري', phone: '+966500000105', email: 'reem.demo@example.com' },
  { name: 'فهد المطيري', phone: '+966500000106', email: 'fahd.demo@example.com' },
];

/** [bookIndex, borrowerIndex, state, startOffset, dueOffset, returnedOffset?, source] */
const BORROWINGS = [
  [1, 0, 'active', -20, -3, null, 'public'], // overdue 3 days
  [2, 1, 'active', -10, 2, null, 'public'], // due soon (2 days)
  [4, 2, 'active', -7, 0, null, 'admin'], // due today
  [5, 3, 'active', -2, 12, null, 'admin'], // active
  [0, 4, 'active', -13, 1, null, 'public'], // due tomorrow
  [6, 5, 'pending', 1, 15, null, 'public'], // pending request
  [7, 0, 'pending', 3, 10, null, 'public'], // pending request
  [1, 2, 'returned', -40, -26, -27, 'public'], // returned early
  [2, 3, 'returned', -30, -16, -14, 'admin'], // returned late
  [8, 1, 'cancelled', -5, 5, null, 'public'],
  [10, 4, 'rejected', -12, -2, null, 'public'],
  [3, 5, 'active', -25, -10, null, 'admin'], // overdue 10 days
];

export async function seedDemoData() {
  return withTransaction(async (client) => {
    const { rows } = await client.query('SELECT count(*)::int AS count FROM books');
    if (rows[0].count > 0) return false;

    const now = today();
    const categoryIds = {};
    for (const name of CATEGORIES) {
      const result = await client.query(
        `INSERT INTO categories (name) VALUES ($1)
         ON CONFLICT ((lower(name))) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [name],
      );
      categoryIds[name] = result.rows[0].id;
    }

    const bookIds = [];
    for (const book of BOOKS) {
      const result = await client.query(
        `INSERT INTO books (title, author, description, category_id, publication_year, total_copies)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [book.title, book.author, book.description, categoryIds[book.category], book.year, book.copies],
      );
      bookIds.push(result.rows[0].id);
    }

    const borrowerIds = [];
    for (const borrower of BORROWERS) {
      const result = await client.query(
        `INSERT INTO borrowers (full_name, phone, email) VALUES ($1, $2, $3)
         ON CONFLICT ON CONSTRAINT borrowers_phone_unique DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id`,
        [borrower.name, borrower.phone, borrower.email],
      );
      borrowerIds.push(result.rows[0].id);
    }

    let counter = 0;
    for (const [bookIndex, borrowerIndex, state, startOffset, dueOffset, returnedOffset, source] of BORROWINGS) {
      counter += 1;
      const dueDate = addDays(now, dueOffset);
      await client.query(
        `INSERT INTO borrowings
           (reference, borrower_id, book_id, state, source, start_date, due_date, original_due_date,
            returned_on, approved_at, closed_at, cancellation_reason)
         VALUES ($1, $2, $3, $4::varchar, $5, $6, $7, $7, $8,
                 CASE WHEN $4::varchar IN ('active', 'returned') THEN now() END,
                 CASE WHEN $4::varchar IN ('returned', 'cancelled', 'rejected') THEN now() END,
                 CASE WHEN $4::varchar = 'rejected' THEN 'لا تتوفر نسخة في الفترة المطلوبة'
                      WHEN $4::varchar = 'cancelled' THEN 'ألغى المستعير الطلب' END)`,
        [
          `BR-DEMO${String(counter).padStart(2, '0')}`,
          borrowerIds[borrowerIndex],
          bookIds[bookIndex],
          state,
          source,
          addDays(now, startOffset),
          dueDate,
          returnedOffset === null ? null : addDays(now, returnedOffset),
        ],
      );
    }

    logger.info('Inserted demo data', { books: BOOKS.length, borrowers: BORROWERS.length, borrowings: BORROWINGS.length });
    return true;
  });
}
