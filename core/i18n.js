/* そよぎ式・複合占い 言葉の部品(FukugoI18n)
   ・文は言語ごと・部分ごとの JSON(i18n/<言語>/<部分>.json)。選んだ言語のファイルだけを読む(設計書 6-3)。
   ・文の中の言葉を入れ替えて文を作ることはしない(12言語で文法が違っても崩れないように)。
     差し込みは数と日付だけ({n} の形)。
   ・数と日付の書き方は端末の Intl に任せる(タイ語は仏暦になる)。
   ・古い WebView(Chrome 51 程度)でも動くように、?. ?? や flat は使わない。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./files.js'));
  else root.FukugoI18n = factory(root.FukugoFiles);
})(this, function (Files) {
  'use strict';
  /* 12言語(設計書 1章・6-4)。name はその言語での名前 */
  var LANGS = [
    { code: 'ja', name: '日本語' },
    { code: 'en', name: 'English' },
    { code: 'zh', name: '中文' },
    { code: 'hi', name: 'हिन्दी' },
    { code: 'ru', name: 'Русский' },
    { code: 'bn', name: 'বাংলা' },
    { code: 'es', name: 'Español' },
    { code: 'mr', name: 'मराठी' },
    { code: 'ta', name: 'தமிழ்' },
    { code: 'fr', name: 'Français' },
    { code: 'pt', name: 'Português' },
    { code: 'th', name: 'ไทย' }
  ];
  var CODES = LANGS.map(function (l) { return l.code; });
  /* ベンガル語の bn-IN は数をベンガル文字の数字(১২)で書くので、文の数字(0〜9)にそろえて -u-nu-latn を付ける(docs/translate_bn.md) */
  var INTL_LOCALE = { ja: 'ja-JP', en: 'en', zh: 'zh-CN', hi: 'hi-IN', ru: 'ru-RU', bn: 'bn-IN-u-nu-latn', es: 'es', mr: 'mr-IN-u-nu-latn', ta: 'ta-IN', fr: 'fr', pt: 'pt-BR', th: 'th-TH' };

  /* ── 文がそろっていない言語の端末で開いた人への、はじめの案内(案18・0.5.6) ──
     画面と占いの文は、いまは日本語・英語・中国語・ヒンディー語・ロシア語・ベンガル語・スペイン語・マラーティー語・タミル語・フランス語・ポルトガル語・タイ語の12言語(app.js の READY)。0.17.0 で LANGS の全部がそろったので、下の langNow が出るのは、12言語のどれでもない端末(英語の案内の langNow)だけ。そのほかの言語の端末には、画面を英語で出したうえで、使い方と「入れたものは端末の中だけ」と
     「画面と占いの文は日本語・英語・中国語・ヒンディー語・ロシア語・ベンガル語・スペイン語・マラーティー語・タミル語・フランス語・ポルトガル語だけ」の一言(langNow)を、その人の言語で出す。短い文だけを、この小さな表で持つ。
     READY の言語(中国語・ヒンディー語・ロシア語・ベンガル語・スペイン語・マラーティー語・タミル語・フランス語・ポルトガル語)の表は、その言語の画面の小さな箱で、相談先と「案内をもう一度」に使う(langNow は出さない)。
     英語の端末(と、設定で英語を選んだ人)には、この案内は出さない(英語の画面のふつうの使い方を出す)。小さな箱で使う help・helpLabel・again は英語の分を使う。
     表にない言語(自信を持って書けていない言語)は英語に落とす。電話番号は書かない。
     文はすべて、やさしい言い方で、ダッシュ記号・びっくりやはてなの記号を使わない。 */
  var INTRO = {
    en: {
      title: 'Welcome to Soyogi Fukugo Uranai',
      usage: 'Choose a reading on the home screen, enter what it needs and press the button. The nine kinds of divination can be read one at a time or together. Results come in three lengths, and the score is only a rough guide to the flow of that period.',
      privacy: 'Your birth date, name, dreams and other entries are saved only on this device. They are never sent anywhere.',
      langNow: 'For now, the screens and the text of the readings are in Japanese, English, Chinese, Hindi, Russian, Bengali, Spanish, Marathi, Tamil, French, Portuguese, and Thai only, so they are shown here in English.',
      help: 'If things feel heavy, you can look for a helpline in your own country.',
      helpLabel: 'Find a helpline (a list of services around the world)',
      ok: 'OK',
      again: 'Read the introduction again'
    },
    zh: {
      title: '欢迎使用 Soyogi 复合占卜',
      usage: '在首页选择一种占卜，输入所需的内容，然后按下按钮。九种占卜可以单独看，也可以叠加起来看。结果有三种篇幅，分数只是这段时间走势的大致参考。',
      privacy: '你输入的出生日期、姓名、梦的内容等，只保存在这台设备里，不会被发送到任何地方。',
      langNow: '目前，画面和占卜的文字只有日语、英语、中文、印地语、俄语、孟加拉语、西班牙语、马拉地语、泰米尔语、法语和葡萄牙语，所以这里以英语显示。',
      help: '如果觉得难受，可以在这里查找你所在国家的求助热线。',
      helpLabel: '查找求助热线（世界各地的服务列表）',
      ok: '好的',
      again: '再看一次简介'
    },
    hi: {
      title: 'Soyogi Fukugo Uranai में आपका स्वागत है',
      usage: 'होम स्क्रीन पर कोई भविष्यफल चुनें, ज़रूरी जानकारी भरें और बटन दबाएँ। नौ तरह के भविष्यफल एक-एक करके भी देखे जा सकते हैं और मिलाकर भी। नतीजे तीन लंबाइयों में मिलते हैं, और अंक केवल उस अवधि के रुझान का मोटा अंदाज़ा हैं।',
      privacy: 'आपकी जन्म तिथि, नाम, सपनों की बातें और बाकी जानकारी केवल इसी डिवाइस में सेव रहती है। यह कहीं भी नहीं भेजी जाती।',
      langNow: 'फ़िलहाल स्क्रीन और भविष्यफल का पाठ केवल जापानी, अंग्रेज़ी, चीनी, हिन्दी, रूसी, बांग्ला, स्पेनिश, मराठी, तमिल, फ़्रेंच और पुर्तगाली में है, इसलिए यहाँ अंग्रेज़ी में दिखाया जाता है।',
      help: 'अगर मन भारी हो, तो यहाँ अपने देश की हेल्पलाइन ढूँढी जा सकती है।',
      helpLabel: 'हेल्पलाइन ढूँढें (दुनिया भर की सेवाओं की सूची)',
      ok: 'ठीक है',
      again: 'परिचय फिर से पढ़ें'
    },
    ru: {
      title: 'Добро пожаловать в Soyogi Fukugo Uranai',
      usage: 'На главном экране выберите гадание, введите нужные данные и нажмите кнопку. Девять видов гаданий можно смотреть по отдельности или вместе. Результат доступен в трёх объёмах, а баллы лишь примерно показывают ход периода.',
      privacy: 'Дата рождения, имя, содержание снов и другие введённые данные хранятся только на этом устройстве. Они никуда не отправляются.',
      langNow: 'Пока экраны и тексты гаданий есть только на японском, английском, китайском, хинди, русском, бенгальском, испанском, маратхи, тамильском, французском и португальском, поэтому здесь они показаны на английском.',
      help: 'Если вам тяжело, здесь можно найти телефон доверия в вашей стране.',
      helpLabel: 'Найти линию помощи (список служб по всему миру)',
      ok: 'Понятно',
      again: 'Прочитать введение ещё раз'
    },
    bn: {
      title: 'Soyogi Fukugo Uranai অ্যাপে স্বাগতম',
      usage: 'শুরুর স্ক্রিনে একটি ভাগ্যগণনা বেছে নিন, দরকারি তথ্য দিন, তারপর বোতাম চাপুন। নয় রকম ভাগ্যগণনা এক এক করেও দেখা যায়, মিলিয়েও দেখা যায়। ফলাফল তিনটি দৈর্ঘ্যে পড়া যায়, আর নম্বর শুধু সেই সময়কালের ঝোঁকের একটা মোটামুটি আন্দাজ।',
      privacy: 'জন্মতারিখ, নাম, স্বপ্নের কথা এবং অন্যান্য তথ্য শুধু এই ডিভাইসের ভেতরেই জমা থাকে। কোথাও পাঠানো হয় না।',
      langNow: 'এখন স্ক্রিন আর ভাগ্যগণনার লেখা শুধু জাপানি, ইংরেজি, চীনা, হিন্দি, রুশ, বাংলা, স্প্যানিশ, মারাঠি, তামিল, ফরাসি ও পর্তুগিজ ভাষায় আছে, তাই এখানে ইংরেজিতে দেখানো হচ্ছে।',
      help: 'মন ভারী লাগলে এখানে নিজের দেশের হেল্পলাইন খুঁজে নিতে পারেন।',
      helpLabel: 'হেল্পলাইন খুঁজুন (বিশ্বজুড়ে সেবার তালিকা)',
      ok: 'ঠিক আছে',
      again: 'পরিচিতি আবার দেখুন'
    },
    es: {
      title: 'Le damos la bienvenida a Soyogi Fukugo Uranai',
      usage: 'En la pantalla de inicio elija una lectura, escriba lo que necesita y pulse el botón. Las nueve lecturas se pueden ver por separado o combinadas. Los resultados tienen tres longitudes, y la puntuación es solo una idea aproximada de la tendencia de ese periodo.',
      privacy: 'Su fecha de nacimiento, su nombre, sus sueños y lo demás que escriba se guardan solo en este dispositivo. No se envían a ningún lugar.',
      langNow: 'Por ahora, las pantallas y los textos de las lecturas están solo en japonés, inglés, chino, hindi, ruso, bengalí, español, maratí, tamil, francés y portugués, así que aquí se muestran en inglés.',
      help: 'Si está pasando por un momento difícil, aquí puede buscar una línea de ayuda de su país.',
      helpLabel: 'Buscar una línea de ayuda (lista de servicios de todo el mundo)',
      ok: 'Entendido',
      again: 'Ver la introducción otra vez'
    },
    mr: {
      title: 'Soyogi Fukugo Uranai ॲपमध्ये आपले स्वागत आहे',
      usage: 'सुरुवातीच्या स्क्रीनवर एखादे भविष्य-वाचन निवडा, आवश्यक माहिती भरा आणि बटण दाबा। 9 प्रकारची भविष्य-वाचने एकेक करूनही पाहता येतात आणि एकत्र करूनही। निकाल तीन लांबींमध्ये वाचता येतात, आणि गुण हा त्या कालावधीतील कलाचा केवळ एक ढोबळ अंदाज आहे।',
      privacy: 'आपण भरलेली जन्मतारीख, नाव, स्वप्नातील गोष्टी आणि इतर माहिती फक्त याच डिव्हाइसमध्ये साठवली जाते। ती कुठेही पाठवली जात नाही।',
      langNow: 'सध्या स्क्रीन आणि भविष्य-वाचनाचा मजकूर फक्त जपानी, इंग्रजी, चिनी, हिंदी, रशियन, बंगाली, स्पॅनिश, मराठी, तमिळ, फ्रेंच आणि पोर्तुगीज भाषांमध्ये आहे, म्हणून हे सर्व येथे इंग्रजीत दाखवले जाते।',
      help: 'मन जड वाटत असल्यास, आपल्या देशातील मदत केंद्र येथे शोधता येते।',
      helpLabel: 'मदत केंद्र शोधा (जगभरातील सेवांची यादी)',
      ok: 'ठीक आहे',
      again: 'परिचय पुन्हा वाचा'
    },
    ta: {
      title: 'Soyogi Fukugo Uranai ஆப்புக்கு வரவேற்கிறோம்',
      usage: 'தொடக்கத் திரையில் ஒரு பலன் முறையைத் தேர்வுசெய்து, தேவையானவற்றை உள்ளிட்டு, பொத்தானை அழுத்துங்கள். 9 வகைப் பலன்களைத் தனித்தனியாகவும் ஒன்றுசேர்த்தும் பார்க்கலாம். முடிவுகள் மூன்று அளவுகளில் கிடைக்கும், மதிப்பெண் அந்தக் காலத்தின் போக்கைக் காட்டும் தோராயமான குறிப்பு மட்டுமே.',
      privacy: 'பிறந்த தேதி, பெயர், கனவில் வந்தவை உள்ளிட்ட விவரங்கள் இந்தச் சாதனத்தில் மட்டுமே சேமிக்கப்படும். அவை எங்கும் அனுப்பப்படாது.',
      langNow: 'இப்போதைக்குத் திரைகளும் பலன் வாசகங்களும் ஜப்பானியம், ஆங்கிலம், சீனம், இந்தி, ரஷ்யன், வங்காளம், ஸ்பானிஷ், மராத்தி, தமிழ், பிரெஞ்சு, போர்ச்சுகீஸ் ஆகிய மொழிகளில் மட்டுமே உள்ளன, எனவே இங்கே ஆங்கிலத்தில் காட்டப்படுகின்றன.',
      help: 'மனம் பாரமாக இருந்தால், உங்கள் நாட்டில் உள்ள உதவி மையத்தைத் தேடலாம்.',
      helpLabel: 'உதவி மையத்தைத் தேட (உலகளாவிய சேவைப் பட்டியல்)',
      ok: 'சரி',
      again: 'அறிமுகத்தை மீண்டும் படிக்க'
    },
    fr: {
      title: 'Bienvenue dans Soyogi Fukugo Uranai',
      usage: "Sur l’écran d’accueil, choisissez une lecture, saisissez ce qu’il faut et appuyez sur le bouton. Les neuf sortes de divination se lisent séparément ou ensemble. Les résultats existent en trois longueurs, et le score n’est qu’une indication approximative de la tendance de la période.",
      privacy: "Votre date de naissance, votre nom, vos rêves et les autres informations saisies sont conservés uniquement sur cet appareil. Elles ne sont envoyées nulle part.",
      langNow: "Pour le moment, les écrans et les textes des lectures sont uniquement en japonais, en anglais, en chinois, en hindi, en russe, en bengali, en espagnol, en marathi, en tamoul, en français et en portugais, c’est pourquoi ils s’affichent ici en anglais.",
      help: "Si vous traversez un moment difficile, vous pouvez chercher ici une ligne d’écoute de votre pays.",
      helpLabel: "Trouver une ligne d’écoute (liste de services dans le monde)",
      ok: 'Compris',
      again: "Revoir l’introduction"
    },
    pt: {
      title: 'Este é o Soyogi Fukugo Uranai',
      usage: 'Na tela inicial, escolha uma leitura, preencha o que ela pede e toque no botão. As nove formas de adivinhação podem ser lidas separadas ou combinadas. Os resultados têm três tamanhos, e a pontuação é só uma indicação aproximada da tendência do período.',
      privacy: 'Sua data de nascimento, seu nome, seus sonhos e o que mais você digitar ficam guardados somente neste aparelho. Nada é enviado para lugar nenhum.',
      langNow: 'Por enquanto, as telas e os textos das leituras estão somente em japonês, inglês, chinês, híndi, russo, bengali, espanhol, marati, tâmil, francês e português, por isso aparecem aqui em inglês.',
      help: 'Se você está passando por um momento difícil, pode procurar aqui uma linha de apoio do seu país.',
      helpLabel: 'Procurar uma linha de apoio (lista de serviços do mundo todo)',
      ok: 'Entendi',
      again: 'Ver a introdução de novo'
    },
    th: {
      title: 'ยินดีต้อนรับสู่ Soyogi Fukugo Uranai',
      usage: 'เลือกคำทำนายจากหน้าแรก กรอกข้อมูลที่ต้องใช้ แล้วกดปุ่ม คำทำนายทั้งเก้าแบบอ่านแยกกันหรืออ่านรวมกันก็ได้ ผลลัพธ์มีสามความยาว และคะแนนเป็นเพียงแนวทางคร่าวๆ ของช่วงเวลานั้น',
      privacy: 'วันเกิด ชื่อ เรื่องความฝัน และข้อมูลอื่นที่กรอก จะเก็บไว้ในอุปกรณ์เครื่องนี้เท่านั้น ไม่ถูกส่งไปที่ไหน',
      langNow: 'ตอนนี้หน้าจอและข้อความคำทำนายมีเฉพาะภาษาญี่ปุ่น ภาษาอังกฤษ ภาษาจีน ภาษาฮินดี ภาษารัสเซีย ภาษาเบงกาลี ภาษาสเปน ภาษามราฐี ภาษาทมิฬ ภาษาฝรั่งเศส และภาษาโปรตุเกส จึงแสดงเป็นภาษาอังกฤษ',
      help: 'หากรู้สึกหนักใจ คุณสามารถค้นหาสายด่วนช่วยเหลือของประเทศคุณได้ที่นี่',
      helpLabel: 'ค้นหาสายด่วนช่วยเหลือ (รายชื่อบริการทั่วโลก)',
      ok: 'เข้าใจแล้ว',
      again: 'ดูคำแนะนำอีกครั้ง'
    }
  };   // 12言語とも READY なので、langNow が出るのは en だけ(12言語のどれでもない端末)。ほかの言語の langNow は使わない
  function intro(code) { return INTRO[code] || INTRO.en; }
  function hasIntro(code) { return Object.prototype.hasOwnProperty.call(INTRO, code); }

  /* ── 相談窓口のリンク(言語ごとに差し替えられる表)。日本語は今までの窓口。日本以外は、世界の相談先を国ごとに探せる一覧のページ
     (Find A Helpline。ThroughLine が運営。国際自殺予防学会のページからも紹介されていることを確かめた)。電話番号は書かない ── */
  var WORLD_HELP = 'https://findahelpline.com/';
  var HELP = {
    ja: { mamoru: 'https://www.mhlw.go.jp/mamorouyokokoro/', dv: 'https://soudanplus.jp/', list: 'https://www.mhlw.go.jp/mamorouyokokoro/' }
  };
  /* kind: 'mamoru'(心の相談) か 'dv'。ほかの言語の表を足すときは HELP['xx'] = { mamoru:…, dv:…, list:… } を足す */
  function helpUrl(code, kind) {
    var h = HELP[code];
    if (!h) return WORLD_HELP;
    return h[kind] || h.list || WORLD_HELP;
  }

  var lang = 'ja';
  var dict = {};          // 読み込んだ文(部分ごと)
  var loader = null;      // (lang, part) → Promise<object>。ブラウザでは fetch、試験では fs

  /* 端末の言語から、12言語のどれかを選ぶ。なければ英語 */
  function detect(list) {
    var prefs = list || [];
    for (var i = 0; i < prefs.length; i++) {
      var c = String(prefs[i] || '').toLowerCase().split('-')[0];
      if (CODES.indexOf(c) >= 0) return c;
    }
    return 'en';
  }

  function setLoader(fn) { loader = fn; }
  function defaultLoader(code, part) {
    return Files.json('i18n/' + code + '/' + part + '.json');
  }

  /* 言語を決めて、要る部分(例 ['ui'])を読む */
  function use(code, parts) {
    if (CODES.indexOf(code) < 0) code = 'en';
    var load = loader || defaultLoader;
    return Promise.all(parts.map(function (p) { return load(code, p).then(function (d) { return [p, d]; }); })).then(function (list) {
      lang = code;
      dict = {};
      list.forEach(function (x) { dict[x[0]] = x[1]; });
      return code;
    });
  }

  /* 今の言語に、まだ読んでいない部分を足して読む(占いの文は、その占いを開いたときに読む) */
  function need(parts) {
    var load = loader || defaultLoader;
    var code = lang;
    var miss = parts.filter(function (p) { return !dict[p]; });
    return Promise.all(miss.map(function (p) { return load(code, p).then(function (d) { if (code === lang) dict[p] = d; }); })).then(function () { return code; });
  }
  function has(part) { return !!dict[part]; }
  function part(name) { return dict[name] || null; }
  /* その言語の文のファイルがあるか(試験と言語の選び方に使う) */
  function exists(key) {
    var dot = key.indexOf('.'), p = dict[key.slice(0, dot)];
    return !!(p && p[key.slice(dot + 1)] != null);
  }

  /* タイ語の年は仏暦(พ.ศ. = 西暦+543)で書くのがふつう(Intl の th-TH も仏暦で返す)。計算と保存はずっと西暦のまま、見せるときと、生まれ年の欄から受け取るときだけ変える(0.17.0)。
     yearOut: 西暦→見せる年。yearIn: 欄の年→西暦(2400 以上なら仏暦とみなす。1990 のように西暦で入れた人の年はそのまま)。
     BE_KEYS: 年の数を差しこむ文(生年月日・こよみの月の見出し・歳運の印)。大運の「{y}歳」のような年齢の文は入れない */
  var BE = 543, BE_KEYS = /^ui\.ymd$|\.lab\.(monthFmt|whenSaiun|blockSaiun|tlYear)$/;
  function yearOut(y) { return lang === 'th' && +y >= 1000 && +y < 2400 ? +y + BE : y; }
  function yearIn(y) { return lang === 'th' && +y >= 2400 ? +y - BE : y; }
  function beVars(vars) { var o = {}, k; for (k in vars) o[k] = (k === 'y' || k === 'n') ? yearOut(vars[k]) : vars[k]; return o; }

  /* 差しこむ値が「2026-12-23」の形の日付なら、タイ語では「23 ธันวาคม 2569」にする(ほかの言語は今までどおり) */
  function thDates(vars) {
    var o = vars, k, m;
    for (k in vars) {
      m = typeof vars[k] === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(vars[k]) : null;
      if (!m) continue;
      if (o === vars) { o = {}; for (var j in vars) o[j] = vars[j]; }
      o[k] = formatDate(Date.UTC(+m[1], +m[2] - 1, +m[3]), { year: 'numeric', month: 'long', day: 'numeric' }, 'UTC');
    }
    return o;
  }

  /* 文を引く。key は「部分.名前」(例 'ui.title')。vars は数や日付の差し込み */
  function t(key, vars) {
    if (vars && lang === 'th') vars = thDates(BE_KEYS.test(key) ? beVars(vars) : vars);
    var dot = key.indexOf('.');
    var part = dict[key.slice(0, dot)];
    var s = part ? part[key.slice(dot + 1)] : null;
    if (s == null) return '[' + key + ']';
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? m : String(vars[k]); });
    return s;
  }
  /* 数で語の形が変わる文。ロシア語は「1の形|2〜4の形|5の形」と | で並べて書く(例 "раз|раза|раз")。| の無い文はそのまま */
  function tn(key, n, vars) {
    var s = t(key, vars);
    if (s.indexOf('|') < 0) return s;
    var f = s.split('|'), a = Math.abs(Math.floor(n)), m10 = a % 10, m100 = a % 100;
    var i = (m10 === 1 && m100 !== 11) ? 0 : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? 1 : 2;
    return f[i] != null ? f[i] : f[f.length - 1];
  }

  /* 文と文のあいだ: 日本語と中国語は空白なし、ほかの言語は空白ひとつ */
  function sentSep() { return (lang === 'ja' || lang === 'zh') ? '' : ' '; }
  /* ならべるときの区切り: 日本語は「・」、中国語は「、」、ほかの言語はカンマと空白 */
  function listSep() { return lang === 'ja' ? '・' : lang === 'zh' ? '、' : ', '; }
  function locale() { return INTL_LOCALE[lang] || lang; }
  function formatNumber(n, opt) { return new Intl.NumberFormat(locale(), opt).format(n); }
  function formatDate(ms, opt, timeZone) {
    var o = {};
    for (var k in (opt || {})) o[k] = opt[k];
    if (timeZone) o.timeZone = timeZone;
    var d = new Intl.DateTimeFormat(locale(), o).format(new Date(ms));
    if (lang === 'pt') return d.replace(/(^|[^0-9])1 (?=de )/, function (m, p) { return p + '1º '; });   // ブラジルでは月の1日を「1º de janeiro」と書く
    return lang === 'fr' ? d.replace(/(^|[^0-9])1 (?=[a-zéû])/, function (m, p) { return p + '1er '; }) : d;   // フランス語の1日は「1er janvier」(端末の Intl は「1 janvier」を返すことがある)
  }

  return { LANGS: LANGS, CODES: CODES, detect: detect, intro: intro, hasIntro: hasIntro, helpUrl: helpUrl, setLoader: setLoader, use: use, need: need, has: has, part: part, exists: exists, t: t, tn: tn,
    lang: function () { return lang; }, sentSep: sentSep, listSep: listSep, locale: locale, formatNumber: formatNumber, formatDate: formatDate, yearOut: yearOut, yearIn: yearIn };
});
