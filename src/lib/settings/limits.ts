// Ayarlar formlarının sınırları. İstemci ve sunucu aynı değerleri kullanır; bu yüzden zod gibi
// sunucu kütüphanelerine bağımlı olmayan ayrı bir dosyada tutulur.

export const PREFERRED_NAME_MAX = 60;
export const BIO_MAX = 300;
export const SKILLS_MAX = 15;
export const INTERESTS_MAX = 10;
export const ITEM_MAX = 40;
export const FACULTY_MAX = 120;
export const DEPARTMENT_MAX = 120;
export const CLASS_YEAR_MAX = 8;
export const GRADUATION_YEAR_MIN = 1950;
