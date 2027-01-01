# Политика конфиденциальности Forum+

Действует с 6 декабря 2026 года. Относится к расширению Forum+ для Chrome и Firefox.

Forum+ работает на форуме EXBO (forum.exbo.net). У расширения нет своего сервера. Оно не собирает аналитику, не показывает рекламу и не продаёт данные.

## Что хранится на вашем устройстве

В хранилище браузера остаются:

- настройки, темы, шаблоны и включённые модули;
- добавленные вами файлы шрифтов. Они хранятся только в этом профиле браузера и доступны для удаления в разделе «Шрифт и размеры» вкладки «Оформление»;
- сохранённая подпись Студии редактора. Она хранится на этом устройстве. После вставки подписи в черновик она становится частью текста сообщения;
- шаблоны сообщений редактора — фрагменты текста, которые вы сохранили кнопкой «Шаблоны». Они хранятся только на этом устройстве и входят в вашу резервную копию настроек;
- закладки, личные заметки об игроках, списки VIP, мута и стоп-слов;
- история музыки профилей, если вы включили её запись в «Профилях». В ней до 50 записей с названием, публичной ссылкой на трек, ником и временем прослушивания. История не синхронизируется, но входит в полную резервную копию. Forum+ предупреждает перед заменой или очисткой списка. Копия без раздела истории сохраняет локальный список, а повреждённый раздел отменяет импорт;
- история последних открытых тем (до 25) и статистика реакций;
- копия вашего списка игнорирования с форума для модуля True Ignore;
- кэши аватаров, кодов профилей и базы предметов.

Если вы включите синхронизацию, браузер сможет перенести основные настройки, личные заметки, списки VIP, стоп-слов и ключевых слов, градиент и сохранённые темы через ваш аккаунт Google или Mozilla. При восстановлении из файла включение синхронизации требует отдельного согласия. По умолчанию переключатель в окне восстановления выключен.

Выбор 7TV, избранные смайлы, шаблоны сообщений, громкость и переключатели музыки и истории прослушивания остаются в текущем профиле браузера. Их можно перенести вручную через резервную копию. Forum+ хранит на устройстве служебную отметку последней успешной записи в хранилище синхронизации, чтобы при сбое защитить локальные изменения.

## Что уходит на сторонние сайты

- **Музыка профиля.** Музыка и запись истории по умолчанию выключены. При обновлении Forum+ сохраняет ваш выбор для каждой настройки. Если вы включили оформление и музыку, при открытии профиля с музыкой или наведении на автора в теме для показа мини-профиля сервис может получить ссылку на трек или альбом (SoundCloud, при наличии доступа) либо ID видео (YouTube) ещё до разрешения автозапуска. Ссылка входит в публичный код оформления.
- **Черновик профиля.** Ввод и импорт ссылки не передают её музыкальному сервису. При включённой музыке запрос отправляется по нажатию «Загрузить данные» (SoundCloud), «Предпрослушать» или при выборе трека из загруженного вами альбома. Эти действия не публикуют код оформления.
- **Доступ к SoundCloud.** В разделе «Профили» кнопка «Доступ к SoundCloud» открывает окно подтверждения доступа по HTTPS только к on.soundcloud.com, soundcloud.com, api-v2.soundcloud.com, a-v2.sndcdn.com и wave.sndcdn.com. Ранее выданный доступ ко всем сайтам может уже охватывать эти адреса. Доступ можно отозвать в браузере. Общий идентификатор клиента SoundCloud хранится локально сутки, ссылки на потоки используются повторно в памяти до 90 секунд.
- **Воспроизведение.** Плеер напрямую загружает аудио и обложки с серверов SoundCloud и его сети доставки контента (включая `*.sndcdn.com` и `*.media-streaming.soundcloud.cloud`). Также могут загружаться виджет w.soundcloud.com и встроенный плеер www.youtube.com. Сервисы и их сети доставки видят ваш IP-адрес. Дополнительного разрешения на доступ к YouTube не требуется.

- **dpaste.org, запасной вариант bpa.st.** Если код оформления профиля длиннее 65 символов и вы нажимаете «Копировать» в редакторе профиля, код загружается туда и заменяется коротким. Черновик не отправляется на сервисы коротких кодов. В коде ссылки на баннер, аватар и музыку, цвета, статус и кнопки, которые вы задали. Запись публичная: прочитать её может любой, у кого есть код. dpaste.org хранит её год, bpa.st — месяц.
- **forum.exbo.net.** Для загрузки оформления Forum+ запрашивает описание по ID автора. Если ID неизвестен, расширение может запросить профиль и найти ID по нику на самом форуме.
- **dpaste.org, bpa.st, paste.rs.** Когда вы смотрите профиль с коротким кодом Forum+, расширение скачивает этот код. Если фоновый процесс недоступен, тот же код может прочитать встроенная страница расширения без передачи файлов cookie.
- **Сайты с изображениями.** Картинки по ссылкам загружаются с сайтов, где они лежат: ваш фон, баннеры и аватары из профилей других пользователей Forum+, картинки для PNG-снимка поста. Эти сайты видят ваш IP-адрес, как при обычном открытии картинки. Доступ к картинкам с любых сайтов не выдаётся при установке: Forum+ попросит его отдельным окном, только если картинка для вашего действия не загрузилась без него.
- **Google Fonts.** Расширение обращается к нему, когда вы открываете каталог шрифтов или пользуетесь установленным из него шрифтом. Встроенные шрифты и шрифты системы к Google не обращаются.
- **7TV.** Функция выключена по умолчанию. В стартовом наборе «QoL и визуальные правки» её включает только кнопка «Применить с 7TV» после пояснения о передаче данных. Можно применить тот же набор без 7TV. Если в резервной копии 7TV включён, а у вас выключен, включить его при восстановлении можно отдельным переключателем. Избранное можно восстановить без обращений к сервису. После включения «Смайлов 7TV» в разделе «Удобства форума» Forum+ загружает глобальный набор с api.7tv.app и кэширует его на 12 часов. В API отправляются поисковые запросы из каталога и неизвестные имена из отдельных кодов `:Имя:` в опубликованных сообщениях темы. Для предпросмотра черновиков Forum+ не ищет имена через API. Остальной текст постов и данные аккаунта форума остаются на устройстве. Имена и идентификаторы найденных смайлов сохраняются локально вместе с избранным. При выключении функции Forum+ прекращает обращения к 7TV и сохраняет избранное. 7TV получает IP-адрес и идентификаторы картинок, загружаемых с cdn.7tv.app. Адрес страницы форума в запросе картинки не передаётся. При создании PNG-снимка Forum+ может повторно загрузить картинки смайлов с cdn.7tv.app. Сам снимок создаётся на устройстве. Имена и ID избранных смайлов входят в JSON-файл при экспорте настроек.
- **raw.githubusercontent.com.** Модуль анонимизации загружает оттуда публичную базу предметов STALCRAFT. Ваши данные туда не передаются.
- **YouTube (youtube-nocookie.com).** Подключается, когда вы открываете видео во встроенном просмотрщике.

На самом форуме Forum+ действует от вашего имени только по вашему нажатию: ставит реакцию, отправляет быстрый ответ. Кроме того, расширение читает данные форума, которые и так доступны вашему аккаунту, например список игнорирования. Всё это идёт через обычные запросы форума.

Когда вы открываете галерею, расширение запрашивает у форума доступные сообщения темы, чтобы собрать изображения. При включённом автообновлении темы расширение периодически проверяет новые сообщения на видимой вкладке форума. Оба стартовых набора QoL включают автообновление.

Фильтры поиска Forum+ включены по умолчанию. Если вы вошли в аккаунт и ввели от двух символов ника в поле автора, Forum+ запрашивает подсказки у самого форума по введённой части ника. Для гостей используются только имена, уже загруженные на странице. По кнопке «Найти» расширение запрашивает у форума темы по основному запросу или страницы сообщений с указанным автором либо без него. Даты, ключевые слова и типы вложений проверяются в браузере. Forum+ не сохраняет историю поисковых запросов.

## Удаление данных

Все локальные данные удаляются вместе с расширением. Кнопка «Сбросить вид и функции» в панели F+ возвращает настройки к исходным. Записи на dpaste.org и bpa.st удаляются автоматически, когда истекает срок хранения.

## Контакты

Вопросы и запросы: [GitHub Issues](https://github.com/Stalcraft-Dev-Team/Forum-Plus/issues).

---

# Forum+ Privacy Policy (English)

Effective December 6, 2026.

Forum+ works on the EXBO forum (forum.exbo.net). It has no server of its own. It collects no analytics, shows no ads and sells no data.

**Stored on your device:**

- settings, themes and templates;
- font files you import, stored only in this browser profile and removable from the Appearance tab;
- the saved editor signature, stored on this device. Inserting a signature into a draft adds it to the message text;
- bookmarks and personal notes about players;
- profile music history, if you enable recording under Profiles. Up to 50 entries include the title, public track link, username and playback time. History stays local and is included in full backups. It does not sync. Forum+ warns you before replacing or clearing the list. A backup without this section preserves your local list. An invalid section cancels the import.
- the last 25 opened topics and reaction statistics;
- a copy of your forum ignore list;
- caches.

If you enable sync, your browser can transfer your main settings, personal notes, VIP list, stop words, keywords, gradient and saved themes through your Google or Mozilla account. Enabling sync while restoring a backup requires separate consent. The switch in the restore dialog is off by default.

Your choice to enable 7TV, favorite emotes, message templates, playback volume and the switches for profile music and listening history stay in this browser profile. You can transfer them manually in a backup. Forum+ stores a local record of the last successful write to the browser’s sync storage to protect local edits when a write fails.

**Sent to third parties:**

- **Profile music.** Music and history recording are both off by default. Updates preserve each saved choice. If you enable profile styling and music, opening a profile with music or hovering over an author to show a mini-profile in a discussion can send the track or album URL to SoundCloud (if access is granted) or the video ID to YouTube before the browser allows autoplay. The music link is part of the public profile design code.
- **Profile drafts.** Typing or importing a link does not send it to the music service. With music enabled, requests are triggered by “Загрузить данные” (Load data, SoundCloud), “Предпрослушать” (Preview) or selecting a track from an album you loaded. These actions do not publish the profile design code.
- **SoundCloud access.** Under Profiles, “Доступ к SoundCloud” (SoundCloud access) opens a confirmation window requesting HTTPS access only to on.soundcloud.com, soundcloud.com, api-v2.soundcloud.com, a-v2.sndcdn.com and wave.sndcdn.com. Previously granted access to all sites may already cover these hosts. You can revoke access in your browser. The shared SoundCloud client ID is cached locally for one day and stream URLs are reused in memory for up to 90 seconds.
- **Playback.** The player loads audio and artwork directly from SoundCloud and its content delivery network (including `*.sndcdn.com` and `*.media-streaming.soundcloud.cloud`). The w.soundcloud.com widget and the www.youtube.com embedded player can also load. These services and their content delivery networks see your IP address. YouTube requires no additional host permission.

- **dpaste.org (fallback bpa.st).** When your profile design code is longer than 65 characters and you press "Copy" in the profile editor, the code is uploaded there and replaced with a short one. Drafts are not sent to these paste services. The code contains image and music links, colours, status and buttons. The entry is public. dpaste.org keeps it for 365 days, bpa.st for one month.
- **forum.exbo.net.** Forum+ reads profile descriptions by author ID. When the ID is unknown, it may request a profile and look up the ID by username on the forum itself.
- **dpaste.org, bpa.st, paste.rs.** Short codes are read from these sites when you view a profile that uses one. If the background process is unavailable, a bundled extension page may read the same code without cookies.
- **Image hosts.** Images you or other Forum+ users link to are loaded from the sites that host them. Access to images on any site is not granted at install: Forum+ asks for it in a separate window only when an image needed for your action could not be loaded without it.
- **Google Fonts.** Contacted when you open the font catalog or use a font installed from it. Built-in and system fonts do not contact Google.
- **7TV.** This feature is off by default. In the “QoL и визуальные правки” starter preset, only “Применить с 7TV” (Apply with 7TV) enables it after a data sharing notice. You can apply the same preset without 7TV. If a backup has 7TV enabled and your current settings do not, the restore dialog offers a separate switch that is off by default. You can restore favorites without contacting 7TV. Once you enable 7TV emotes in the forum features panel, Forum+ fetches the global emote set from api.7tv.app and caches it locally for 12 hours. The API receives picker search queries and uncached names from standalone `:Name:` codes in published discussion posts. Previewing a draft does not trigger API lookups for names. The rest of the post and forum account data stay on the device. Resolved names and IDs are cached locally. Turning the feature off stops requests to 7TV and keeps your local favorites. 7TV receives the IP address and IDs of images loaded from cdn.7tv.app. Image requests omit the forum page URL. When you create a PNG of a post, Forum+ may fetch its emote images again from cdn.7tv.app. The screenshot is generated on your device. Favorite emote names and IDs are included when you export a JSON backup.
- **raw.githubusercontent.com.** The public STALCRAFT item database is loaded from there.
- **YouTube (youtube-nocookie.com).** Contacted when you open a video in the viewer.

On the forum itself, Forum+ acts for you only when you click, for example to react or to send a quick reply.

When you open a gallery, the extension requests the accessible posts in that forum discussion to collect their images. When live thread updates are enabled, the extension periodically checks for new posts on the visible forum tab. Both QoL starter presets enable live updates.

Forum+ search filters are enabled by default. When you are signed in and enter at least two username characters in the author field, Forum+ sends the partial username to the forum for suggestions. Guests see names already loaded on the page. When you select Search, Forum+ requests matching discussions or pages of posts from the forum, optionally by author. Dates, keywords and attachment types are checked in your browser. Forum+ does not save a search history.

**Deleting data and contact.** Removing the extension deletes all local data. The F+ panel also has a button that resets settings to defaults. For questions, use [GitHub Issues](https://github.com/Stalcraft-Dev-Team/Forum-Plus/issues).
