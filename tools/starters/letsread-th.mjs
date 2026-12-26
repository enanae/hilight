/**
 * The Thai starter book from Let's Read (see letsread-book.mjs, which builds it): its stories, the ones kept out of it, and
 * what the book itself says. Global Storybooks has no Thai, and Project Gutenberg's few Thai books are a century old.
 */
import { LICENCE, LICENCE_URL } from './letsread-licence.mjs';

/** Let's Read's number for Thai, in the address of a story in Thai. */
const LETS_READ_NUMBER = '5018465005993984';

/**
 * The stories of the book, easiest first by Let's Read's level (1, 2, 3 and 5): `id` is the Thai book, `master` the
 * story it was translated from (in the story's address on the site), `level` Let's Read's level as its site gives it
 * (older EPUB files do not say).
 */
const STORIES = [
  { id: '7cd7e6c6-edf2-4275-92af-a3d1e9590414', master: '6a9732dd-4040-439a-a780-2ed9e949f871', level: '1' },
  { id: 'c25570db-4b3a-4b8d-974b-f1ee885315c0', master: '7ec91262-2c1a-4237-a191-bf8f49edba3e', level: '1' },
  { id: '725a88d6-5b8b-4059-9d98-b022f9b15e0a', master: 'c4228c90-cec0-466b-84a5-92b3d48a6c3f', level: '1' },
  { id: '51487c5a-36ea-456e-9b50-7924d3510803', master: '1df9a62d-abd0-4b47-8c32-ad4435e12ed3', level: '1' },
  { id: '90695b58-f1de-4806-ba55-1330bf9544a5', master: 'ead7faf2-37e5-42f3-a5bb-7bb8d8cd9c86', level: '1' },
  { id: '24c81db1-97e7-4a3f-8664-5dda5b9abb88', master: '7de6c39a-59a9-4cd2-8ef6-464ae487561d', level: '1' },
  { id: 'b269c24a-d7cf-4375-8c72-e844cd7aaf15', master: '53b9117c-c1e0-4d49-8437-aa0663baa078', level: '1' },
  { id: 'b440b903-da97-4c32-9184-c042ab46ffa4', master: '742426bb-9fbc-46fb-b9e2-4ff812665858', level: '1' },
  { id: 'db1f109c-1088-42c3-9333-2c37fa5110b4', master: 'c93dc3a0-23cd-4a09-b91d-bf14f5253565', level: '2' },
  { id: '935518a2-3d5c-4f71-a79e-e1b9dc9c4005', master: '8652488e-c9b3-4df1-95d9-0c45058324de', level: '2' },
  { id: '33dcbc90-328e-40f0-8f9e-c0d902fcf8c4', master: '9fef53e9-b5db-4dd8-a8b6-ae6c064edc3a', level: '2' },
  { id: '7ee7f7eb-3103-414a-9dd7-2c1e3c0393c9', master: '94fe8e55-bbef-4349-a373-4764571d0584', level: '2' },
  { id: '59aecd33-d0a7-4373-8375-54465f32e42a', master: 'b6811ce4-6434-4aa5-a29a-8e08756f0ecf', level: '2' },
  { id: '64fa3924-24ae-45eb-a71d-8c4937b6d59f', master: '3768919d-f491-49d7-bce5-3acbcdcb4b17', level: '2' },
  { id: 'a2bda5fe-883a-4033-ab32-7547e086b676', master: 'be115a44-d8d9-4836-b8c5-545dda208c5c', level: '2' },
  { id: '7dae081f-9d50-49d9-9d77-eb3325215f91', master: '8d6490c6-cc4d-4915-8eb3-516cfb7f2f76', level: '2' },
  { id: 'db9a60e3-783a-488d-a64c-355fe0820e7e', master: '5dfea155-6583-4704-95e5-06df473bad86', level: '2' },
  { id: 'ce378d85-466e-4349-a5b1-61922c196054', master: 'f86c1504-8b53-4ca0-8cc8-ffa861e2986c', level: '3' },
  { id: 'e6ea5916-4fc3-4e15-9723-21bc79682f96', master: '49ae1a04-2c25-447f-8de9-ccef7a5b9f8a', level: '3' },
  { id: 'db8e9ef8-2097-4858-b4ae-e86fad52a897', master: 'a9c25ead-57b1-40bb-a994-e86a97df456a', level: '3' },
  { id: '6b198edd-5d8f-4239-bcd8-f971f57fdbfa', master: '7152351f-6b84-4366-9b33-df12d95f3592', level: '3' },
  { id: '95d8383e-cec8-4d8c-9309-88051e5aceef', master: '986d4159-3e06-409d-b987-7663bc97f1ef', level: '3' },
  { id: 'ab81829b-44b7-49f6-b55b-2e285675dfd3', master: '9338072e-661b-4327-a69d-c456b4940ae1', level: '3' },
  { id: 'ac68f7b8-1139-468e-a213-92931a5ce875', master: 'd4ff5216-c992-4e8f-97d2-dd2c6cbb382c', level: '3' },
  { id: 'cbfe47dd-a785-4420-bf4d-b4747fb4d880', master: '1e7a9c03-5fd8-436d-9c59-bbf9dfaafb76', level: '3' },
  { id: 'f0fd2b8c-690d-4f94-b420-c1e59d069cbf', master: '6ca8890c-4716-4345-8936-4a012f80f100', level: '5' },
  { id: '36b4deba-4611-4315-ad63-49174649c276', master: '528a94a7-6e36-4c69-9129-f8e5b7363f0c', level: '5' },
  { id: 'eeda9e44-4f98-4ad7-aba0-517e01c672ab', master: '0df15b56-e6b9-4f89-b4c5-ae11511d3ded', level: '5' },
];

/** CC BY stories kept out of the book: fresh text for checking HiLight's Thai (see letsread-book.mjs). */
const HELD_OUT = [
  { id: '3092cf08-25c4-4695-a54d-f6ff4a95c737', master: '61e4b99d-44ee-4ec2-9c68-7d9738151379', level: '1' },
  { id: '82d0d2bd-3e1c-4905-949b-498c4367df22', master: 'ac0a8004-6955-406a-a8b3-bb7ee558f596', level: '1' },
  { id: 'b8b45499-8412-44b3-b5a2-191181258c00', master: '1dea40e9-6a32-4f7b-9bf3-cbf370b13198', level: '2' },
  { id: '7c298741-2e7c-43a4-a3e4-94624397beac', master: '423e53c1-d628-4f34-b15e-d43911eacbd9', level: '2' },
  { id: '108975ed-1c3d-45a8-9acf-407ba1883d82', master: '069960e2-8c31-4abe-9037-a66b91a525a6', level: '2' },
  { id: '5416689f-12b3-4aa0-a4cc-e2c0d1a35602', master: 'de0bf701-982a-4b60-971d-30fe6ad82fd0', level: '3' },
  { id: '4a29fb72-df38-401d-84f8-bb3db31ff6e7', master: 'eea95c19-7613-41d5-9871-5ee35e43fbd2', level: '3' },
  { id: 'da88fd2f-075e-423b-a691-9ac66a02a1bc', master: '1e96c7f3-6ffc-405a-a3b8-3750cec48dc3', level: '5' },
  { id: 'a60411ac-83ac-4af8-a03e-81ee05562ab5', master: 'e171c8c0-970d-4486-9036-9c926026100f', level: '5' },
  { id: 'b5b1019c-64fd-4963-bd8c-b1195fdde781', master: 'd65ebef2-d283-4e3b-9581-73a87a693693', level: '5' },
  { id: '6cb1606e-fceb-474c-a994-fe11327aabcc', master: '47832a40-a34c-4542-970c-45b2907ad1d6', level: '5' },
];

/** What the book says, in Thai, so that no English words are read as unknown Thai ones. */
const TEXT = {
  title: 'นิทานจากหลายประเทศ',
  author: 'มูลนิธิเอเชีย',
  contents: 'สารบัญ',
  level: 'ระดับ',
  about: 'เกี่ยวกับหนังสือเล่มนี้',
  translatedBy: (names) => `แปลเป็นภาษาไทยโดย ${names} สำหรับ Let's Read ของมูลนิธิเอเชีย`,
  writtenBy: (names) => `เรื่องโดย ${names}`,
  credit: (story) =>
    [
      `${story.title}`,
      TEXT.writtenBy(story.authors) + (story.publisher ? ` (${story.publisher})` : ''),
      TEXT.translatedBy(story.translators || 'มูลนิธิเอเชีย'),
      `ที่มา: ${story.source}`,
      `สัญญาอนุญาต: ${LICENCE} (${LICENCE_URL})`,
    ].join(' — '),
  intro: [
    "นิทานในเล่มนี้มาจาก Let's Read (https://www.letsreadasia.org/) ห้องสมุดนิทานของมูลนิธิเอเชีย ซึ่งแปลนิทานจากหลายประเทศเป็นภาษาไทย ในเล่มนี้มีเฉพาะเนื้อเรื่อง ไม่มีภาพประกอบ",
    'นิทานทุกเรื่องใช้สัญญาอนุญาตครีเอทีฟคอมมอนส์แบบแสดงที่มา (CC BY 4.0) ซึ่งอนุญาตให้ทุกคนแบ่งปันและดัดแปลงได้ ตราบใดที่ระบุชื่อผู้เขียนและผู้แปล',
  ],
};

/** Pages that are not the story: the funders' notice, the publisher's description, StoryWeaver's note, an answer key. */
const NOT_STORY = /Grand Challenge|Global Book Alliance|ACR GCD|USAID|StoryWeaver platform|ไม่แสวง(?:หา)?(?:ผล)?กำไร|^คำตอบ/u;
/**
 * Lines of credits inside a story, which the last page gives instead: a translator ("แปลโดย ภัสสรา มีผล"), writer
 * (ผู้แต่ง:) or illustrator (ผู้วาดภาพประกอบ:), and lines with no Thai at all ("Under the collaboration between …",
 * "July 2020").
 */
const CREDIT_LINE = /^(?:แปลโดย|ผู้แปล|ผู้แต่ง|ผู้เขียน|ผู้วาดภาพประกอบ)|^[^\p{Script=Thai}]*$/u;
export const THAI = {
  language: 'th',
  name: 'Thai',
  letsReadNumber: LETS_READ_NUMBER,
  stories: STORIES,
  heldOut: HELD_OUT,
  text: TEXT,
  notStory: NOT_STORY,
  creditLine: CREDIT_LINE,
  modified: '2026-12-14T00:00:00Z',
};
