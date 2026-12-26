/**
 * The Indonesian starter book from Let's Read (see letsread-book.mjs, which builds it): its stories, the ones kept out of
 * it, and what the book itself says. Global Storybooks has no Indonesian, and Project Gutenberg next to none.
 */
import { LICENCE, LICENCE_URL } from './letsread-licence.mjs';

/** Let's Read's number for Indonesian, in the address of a story in Indonesian. */
const LETS_READ_NUMBER = '6260074016145408';

/** The stories of the book, easiest first by Let's Read's level (1 to 5); the fields are as in letsread-th.mjs. */
const STORIES = [
  { id: 'b119d255-057b-4d51-abc9-cf367c30c95f', master: 'a936af44-f536-42f9-ab22-296d563ef8c4', level: '1' },
  { id: '9214d84a-2a52-4568-a612-d775f3640f6d', master: 'd88cf65e-287b-4ade-a730-890f1bae2a69', level: '1' },
  { id: '19b61366-68f6-4068-84c0-a447c155caae', master: '10937fd4-86dc-4672-9033-2e8089f4cfe8', level: '1' },
  { id: 'c131765f-330d-43fb-808f-1294b184be1f', master: 'f07cac38-6f12-487c-bb02-ff1b273e8dad', level: '1' },
  { id: '546f7166-9d00-409e-bfd8-9a584deab793', master: 'c0401c7d-c0a1-45cd-89a2-58f626d4d6e3', level: '1' },
  { id: '68bfea4e-837c-479e-8984-2e4817917d10', master: 'cbad2779-23d0-4d5b-a9e9-628ca36085bc', level: '1' },
  { id: '43570c67-1f42-4d13-b2cf-0de527d76ac6', master: 'b2a38520-fd1b-47a4-9300-d5c311383d05', level: '1' },
  { id: 'c4fd31a2-ba5a-4312-a73d-1bf1928dbeb9', master: '92e0606f-a5a4-493e-bf78-8c507e4de359', level: '1' },
  { id: 'd6577d53-cebb-4809-911e-8df8a1ae6a2a', master: '2dae7d26-9113-4a7d-a9e2-7101755eec57', level: '1' },
  { id: 'd1b20787-16cb-4c05-8bea-2ffc3906daa2', master: '1b593592-e521-4602-b1ce-ee771f26879d', level: '2' },
  { id: '371be5b4-f496-4cf5-a592-092e4d5414ec', master: '70ff7d31-fc41-4dc4-8f28-652b40865aba', level: '2' },
  { id: '18fe78e1-fc6b-4b31-aef5-168f491c4a9f', master: '969a6f6b-339d-47cc-8d29-3adbd879b2e3', level: '2' },
  { id: '085cf388-f071-438f-8c42-2bf02ae685ba', master: 'f7bbe6c5-13c3-4892-89ee-e485c59bd2f1', level: '2' },
  { id: '3e9d5a91-a9f5-447b-b175-bafb3efbca6d', master: '485fa27b-712a-4488-9ed2-4de2daacef2c', level: '2' },
  { id: 'ff0e72e6-9f5f-4ead-8a99-04fd1b8867c2', master: '3695932f-f952-4eef-8b85-85a28bb1c418', level: '2' },
  { id: 'df5ce389-e4be-4815-81f0-f3e9f6b4157c', master: 'ae31ac17-7afe-4b73-b8ab-36fccb869dce', level: '2' },
  { id: '2ea9aa48-9ad8-485e-8277-dcef7775bdfe', master: '2cc14e66-3103-4677-8c21-f9a63dd83874', level: '2' },
  { id: '5f2983ec-3520-4c84-9297-87afe855ce9c', master: '673e9498-681e-48ef-a0f9-88692e975831', level: '2' },
  { id: '1dff4099-79b8-498e-99e9-3a8e00fb0824', master: 'b07254a9-7e71-4b9e-8456-2f2492ef3cd1', level: '3' },
  { id: 'f4b70634-bd75-4568-bd69-c26edad2e7e1', master: '09848550-5759-4eda-9bd6-63069729ec1d', level: '3' },
  { id: 'c734f00a-3576-4253-af75-d6db8b2d8bc7', master: 'd9c7ff37-77af-42aa-93f0-c11e005ec92d', level: '3' },
  { id: '6cb05a1e-59c1-4050-b1e8-c77d36943df3', master: 'de0bf701-982a-4b60-971d-30fe6ad82fd0', level: '3' },
  { id: '5932a509-61e7-4ddd-81d5-8df9dd1ef8a7', master: '82c4ca88-e606-46f9-84ff-c2ae4afc8b9e', level: '3' },
  { id: '9d736ca2-fa54-43bc-83f2-09f2c03245ac', master: 'b5e4cff4-7cf5-477f-ba74-3fc57b272cc4', level: '3' },
  { id: '7be7bb5c-51b2-4c34-8ca2-c53f48a3ebf0', master: '0b803965-3564-4d07-9dfe-5af5bdc58670', level: '3' },
  { id: '7f18f39d-6620-4741-951b-3cc43f01b126', master: 'bb8dd81c-abb8-47a8-93db-aa9890f0ddd0', level: '4' },
  { id: '75381c85-c54b-4320-abaa-baf52c9f79df', master: 'fabc324d-b3a8-4682-ad57-9718f70796bc', level: '4' },
  { id: '6f923e37-75b3-4f68-8311-e99a99a256e3', master: 'e171c8c0-970d-4486-9036-9c926026100f', level: '5' },
  { id: '1768525d-1988-4b3f-a2a7-00b5635b1137', master: '9aaeed0b-bda9-4b3c-bfd7-f3c14210928c', level: '5' },
];

/** CC BY stories kept out of the book: fresh text for checking HiLight's Indonesian (see letsread-book.mjs). */
const HELD_OUT = [
  { id: '3d81ef55-2ce6-4512-a530-5bcc46930a26', master: '8460558c-6b72-4b0a-bff4-3a4f398f9f80', level: '1' },
  { id: '417ce9d1-4869-4005-af1d-1ec4f1bf6581', master: 'bc3634c4-cea0-4378-9a09-f1ddd39338e0', level: '1' },
  { id: 'a83d0de2-eb56-492a-8391-3f46fe393727', master: '19885981-eed4-4d4d-9cdb-b7568c32bc21', level: '2' },
  { id: 'ccf68d78-6462-45be-96fe-c6abc093336c', master: '5dfea155-6583-4704-95e5-06df473bad86', level: '2' },
  { id: '2bd1c724-873b-44e6-94d0-503da7da533b', master: 'd202a656-5958-4b6d-a7ed-cae51b7d00e8', level: '2' },
  { id: '0db56f4f-5131-4999-b3d5-5db77a39b390', master: 'e8086c85-633d-4371-bb25-16c4988e916e', level: '3' },
  { id: '51335bac-1522-45f9-b99f-ab8d2d950509', master: 'a1d75991-6150-4c35-91cd-ebc316bb843d', level: '3' },
  { id: '7c4a84a0-8bdb-454b-b4e3-73c57c494c85', master: 'd871089e-c918-42f6-be7d-cb0579dfe96b', level: '3' },
  { id: 'b7e001e9-d968-413b-8619-885d96848d12', master: '7152351f-6b84-4366-9b33-df12d95f3592', level: '3' },
  { id: '59fac1d0-47af-4495-b3e6-f76814513b3a', master: '49ae1a04-2c25-447f-8de9-ccef7a5b9f8a', level: '3' },
  { id: '8aa18f63-ed97-4dfd-80e3-b7c947331a7a', master: 'b75daa98-657d-4167-925b-407abd8f88c9', level: '3' },
  { id: '7d74238e-88c4-411f-a206-d1f31cb990dc', master: '8b632cfb-5ab7-4aec-b9b3-9259002475ee', level: '4' },
  { id: '52c87e67-66bd-4265-abf4-c80a39552e5c', master: '6ca8890c-4716-4345-8936-4a012f80f100', level: '5' },
  { id: 'fb979b70-ed0b-4cb0-87b3-c588dd580ca7', master: '547f4252-15b8-4b10-87b8-573dd836ca78', level: '5' },
];

/** What the book says, in Indonesian, so that no English words are read as unknown Indonesian ones. */
const TEXT = {
  title: 'Cerita dari Berbagai Negeri',
  author: 'The Asia Foundation',
  contents: 'Daftar isi',
  level: 'Tingkat',
  about: 'Tentang buku ini',
  credit: (story) =>
    [
      `${story.title}`,
      `Cerita oleh ${story.authors}${story.publisher ? ` (${story.publisher})` : ''}`,
      `Diterjemahkan ke dalam bahasa Indonesia oleh ${story.translators || 'The Asia Foundation'} untuk Let's Read`,
      `Sumber: ${story.source}`,
      `Lisensi: ${LICENCE} (${LICENCE_URL})`,
    ].join(' — '),
  intro: [
    "Cerita dalam buku ini berasal dari Let's Read (https://www.letsreadasia.org/), perpustakaan buku anak dari The Asia Foundation, yang menerjemahkan cerita dari berbagai negeri ke dalam bahasa Indonesia. Buku ini hanya berisi teks cerita, tanpa gambar.",
    'Semua cerita memakai lisensi Creative Commons Atribusi (CC BY 4.0). Siapa pun boleh membagikan dan mengubahnya, asalkan nama penulis dan penerjemahnya disebutkan.',
  ],
};

/**
 * Pages that are not the story: the notice of the government's language agency, Let's Read's own notice, a publisher's
 * request, questions for a class ("Pertanyaan: 1. ...") and a note to the reader after the story.
 */
const NOT_STORY = /Badan Pengembangan dan Pembinaan Bahasa|Dipersembahkan oleh\s+The Asia Foundation|prakarsa dari program The Asia Foundation|^Penulis, ilustrator, dan CANVAS|^Pertanyaan\b|^Halo,? pembaca/iu;
/** Lines of credits inside a story, which the last page gives instead, and lines with no letter ("."). */
const CREDIT_LINE = /^(?:Penulis|Ilustrator|Penerjemah|Diterjemahkan oleh)\b|^\P{L}*$/u;

export const INDONESIAN = {
  language: 'id',
  name: 'Indonesian',
  letsReadNumber: LETS_READ_NUMBER,
  stories: STORIES,
  heldOut: HELD_OUT,
  text: TEXT,
  notStory: NOT_STORY,
  creditLine: CREDIT_LINE,
  modified: '2026-12-24T00:00:00Z',
};
