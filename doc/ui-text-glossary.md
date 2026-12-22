# Interface text glossary

Approved wording for the interface in English, Russian and Ukrainian. The Ukrainian catalogs are complete, but all Ukrainian still needs a native speaker's check.

It covers interface text in `locales/`. It does not cover people's own records or the Whiskerfield sample.

## Names

| Meaning | English | Russian | Ukrainian |
| --- | --- | --- | --- |
| The product | GeneoGraph | GeneoGraph | GeneoGraph |
| The canvas module | Geneograph | Генеограф | Генеограф |
| Module | Projects | Проекты | Проєкти |
| Module | Family Tree | Семейное древо | Родинне дерево |
| Module | People | Люди | Люди |
| Module | Albums | Альбомы | Альбоми |
| Module | Archive | Архив | Архів |
| Module | Notes | Заметки | Нотатки |
| Module | Places | Места | Місця |

- **English:** capitalize a module name, not the records in it: "Open in Places", but "three places".
- **Russian and Ukrainian:** «раздел «Места»», «розділ «Місця»» when the module is meant.
- **Family tree in Russian:** lowercase inside a sentence («Показать в семейном древе»), capitalized only as a heading or label. Always «древо», not «дерево» or a bare «Древо».

## Terms

| English | Russian | Ukrainian | Do not use |
| --- | --- | --- | --- |
| canvas | холст | полотно | board, доска, дошка |
| canvas-only | только на холсте | лише на полотні | canvas-local |
| sticky note | стикер | стікер | заметка for a sticky |
| note | заметка | нотатка | |
| photo | фото (one), фотографии (several) | фото, фотографії | avatar, picture, снимок in labels |
| place | место | місце | |
| source | источник | джерело | |
| source citation | ссылка на источник | посилання на джерело | цитата |
| file | файл | файл | |
| link (between records) | связь | зв’язок | |
| connection line (on a canvas) | линия связи | лінія зв’язку | |
| relationship (kinship) | родство, родственная связь | родинний зв’язок | |
| partner / spouse | партнёр / супруг(а) | партнер / подружжя | |
| default person | основной человек | основна людина | |
| focus person | человек в фокусе | людина у фокусі | |
| branch reference person | опорный человек | опорна людина | исходная персона |
| starting person (Routes) | исходный человек | початкова людина | |
| last name (forms) | фамилия | прізвище | |
| maiden name | девичья фамилия | дівоче прізвище | maiden surname |
| details | сведения | відомості | подробности |

### More Ukrainian terms

| English | Ukrainian |
| --- | --- |
| Relationships (People view) | Спорідненість |
| relationship type / parentage type | Тип зв’язку / Тип спорідненості |
| Insights | Підказки |
| Review center / Needs review | Центр перевірки / Потрібна перевірка |
| Dismiss | Відхилити |
| inspector | Панель відомостей |
| product tour | ознайомлення |
| transcript | Розшифровка |
| favorites | Вибране |
| connection point (on a canvas) | точка з’єднання |
| adoptive / foster / step relative | названий / прийомний / зведений |
| half sibling | єдинокровний (same father) / єдиноутробний (same mother) / неповнорідний (unknown) |

Names inside sentences with a placeholder stay uninflected: put them after a colon or in «…».

## Actions

| English | Russian | Ukrainian | When |
| --- | --- | --- | --- |
| Edit, Change | Изменить | Змінити | Existing «Редактировать» buttons can stay for now |
| Delete | Удалить | Видалити | The record is gone |
| Remove | Убрать | Прибрати | It leaves this list or place but still exists |
| Remove link | Удалить связь | Видалити зв’язок | The approved shared dialog wording |
| Upload / Download | Загрузить / Скачать | Завантажити / Скачати | Never «загрузить» for a download |
| Clear | Очистить | Очистити | Search and filters |
| Cancel / Undo | Отмена / Отменить | Скасувати / Відмінити | |

## Writing rules

- **Order:** say what happened, then what to do. "Could not save the links. Try again."
- **Plain words:** no internal terms such as provider, importer, parsed, context or ELK.
- **Buttons:** a verb and its object, sentence case, no final period.
- **Address:** Russian «вы» and Ukrainian «ви», lowercase.
- **English:** American spelling: favorite, color, center, organize.
- **Gender:** in Russian, Ukrainian and other languages that need it, use the full form for the person's recorded gender: «Умер» or «Умерла», never «Умер(ла)». Add `_male` and `_female` keys as described in the [localization architecture](localization-architecture.md#2-minimal-translation-api--conventions). When the gender is unknown, never guess from the name. Living status uses the male form: «Жив» and «Умер», Ukrainian «Живий» and «Помер»; never «Здравствует» or «Нет в живых». Other text stays neutral. «Супруг(а)» is the only shortened form, for unknown gender or a choice that covers both. A label for many people is plural: «Живые», «Умершие».
- **Life dates in lists:** worded as on the Family Tree card, without “Born” or “Died”: “1950 – 2001”, “? – 2001”, “1950 – ?” for a person who died or whose status is unknown, and only the birth date for a living person (nothing when it is unknown, never “?”). Use `personLifeDates` or `personLifeDatesLine`.
- **Punctuation:** one ellipsis character (…), curly apostrophes (’), «ёлочки» in Russian and Ukrainian, “ ” in English. Keep the letter «ё».
- **Non-breaking spaces:** do not add them to catalogs. The ru-text and humanizer-uk skills suggest them, but this app's text is also searched and compared in tests.

This glossary takes priority over any writing skill.
