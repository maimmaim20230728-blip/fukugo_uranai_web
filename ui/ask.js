/* そよぎ式・複合占い 問いを書いて占う画面(タロットの6つ目の占い方 'ask'。#/m/tarot/ask。0.4.0 から)
   設計書 = D:\メイン\問いを読むタロット_設計書_20261210.md の4章(確かめのカード)
   流れ: 問いを書く →「読む」→(強いつらさの言葉があれば、先に受け止めの画面)→「こう読みました」のカード →(直すなら、1つの画面に1つの選び)→ この読みで占う
   ・問いを読むのは、この端末の中の辞書(core/qread.js と data/qread_ja.json)だけ。問いの文はどこにも送らない。
   ・公的な窓口へのリンクは、押したときだけネットにつながる(問いの文は送らない)。電話番号は書かない。
   ・直す画面は、1つの画面に1つの問いと大きなボタン。選んだら「こう読みました」へもどる。
   ・古い WebView(Chrome 51 程度)でも動くように、var と function だけで書く。インラインの style 属性は使わない(CSP)。 */
(function () {
  'use strict';
  var A = window.FukugoApp, I = window.FukugoI18n, H = window.FukugoHistory, Q = window.FukugoQRead, Snd = window.FukugoSound, Period = window.FukugoPeriod, Keep = window.FukugoKeep;
  var t = I.t, esc = A.esc, $ = A.$, on = A.on, panel = A.panel;
  var K = 'qtarot.lab.';
  var LINKS = { mamoru: 'https://www.mhlw.go.jp/mamorouyokokoro/', dv: 'https://soudanplus.jp/' };
  var TYPES = ['feeling', 'animal', 'outcome', 'axis', 'act', 'choose', 'timing', 'advice', 'self', 'relation', 'general', 'lost'];
  var AXES = ['happy_hard', 'go_stumble', 'gain_loss', 'last_end', 'up_down', 'near_far', 'pass_fail', 'regret_ok', 'easy_hard', 'custom'];
  var EVENTS = ['end', 'start', 'tell', 'move', 'wait', 'meet', 'keep', 'none'];
  var THEMES = ['general', 'love', 'work', 'money', 'health', 'people'];
  var UNITS = ['month', 'season', 'weekday', 'free'];
  var FROMS = ['this', 'next', 'jan'];
  /* 書き直すときのために、この画面を開いている間だけ覚えておく(端末にも残さない。画面を開き直すたびに空にする) */
  var state = null;
  function fresh() { return { text: '', reading: null, from: 'this', single: false, typeOnly: false, noSave: false }; }

  function L(k, v) { return esc(t(K + k, v)); }
  function tz() { return Period && Period.defaultTz ? Period.defaultTz() : undefined; }

  /* 公的な窓口へのリンク(押したときだけネットにつながる) */
  function helpLink(kind) {
    return '<p class="ask-help"><a class="btn sub" href="' + LINKS[kind] + '" target="_blank" rel="noopener noreferrer">' + L('link_' + kind) + '</a></p>' +
      '<p class="note center">' + L('link_note') + '</p>';
  }

  A.askHelpLink = helpLink;   // 結果の画面の知らせ(ui/draw_tarot.js の vis 'help:<窓口>')も、ここで作る

  /* 強いつらさの言葉の見分け(案17)。夢占いの言葉と、タロットの問いの欄(問いを書いて占う以外)も、問いを書いて占うと同じ辞書・同じ読みでかける。
     texts は文の並び。1つでも強いつらさの言葉があれば true を返す(Promise)。辞書は端末の中のもの(data/qread_ja.json)で、文はどこにも送らない */
  /* 日本語の辞書が使えない言語のための、強いつらさの言葉の短い表(小文字にして、語の切れ目で見る)。当たっても止めずに、受け止めの一言と窓口を先に出すだけ */
  var STRONG = {
    en: [/\bsuicid/, /\bkill(ing)? my ?self\b/, /\b(want|wanna|wanted|going) to die\b/, /\bwish i (was|were) dead\b/, /\bbetter off dead\b/,
      /\bend(ing)? (my life|it all)\b/, /\btak(e|ing) my (own )?life\b/, /\bself ?-? ?harm/, /\b(hurt|hurting|harm|harming|cut|cutting) my ?self\b/,
      /\bno reason to (live|go on)\b/, /\b(don't|dont|do not|no longer) want to (live|be alive|exist)\b/, /\b(can't|cant|cannot) go on\b/, /\boverdos/, /\bdisappear forever\b/],
    /* 中国語: 語の区切りが無いので \b は使わない。繁体字で打つ人もいるので両方の字を入れる。「去死」(人をののしる言い方)や「安眠药」(眠りの話)のように、つらさと別の意味で多く使う言葉は入れない(自分のことの「我想去死」だけ入れる)。「想死你了」(会いたくてたまらない)と「不想活在过去」(過去にとらわれたくない)は当てない */
    zh: [/想死(?![你您他她它])/, /(我|真的?|好|很|都)想去死/, /自[杀殺]/, /轻生|輕生/, /不想(再)?活(?!在)/, /活不下去/, /[结結]束(自己的)?生命/, /了[结結]自己/, /[结結]束一切/, /割腕/, /自[残殘]/, /自[伤傷]/,
      /[伤傷]害自己/, /跳[楼樓]/, /[寻尋]死/, /一死了之/, /死了算了/, /不如死了/, /活[着著]没有?意[思义義]/, /想(永远|永遠)?消失/, /没有?活下去的理由/]
  };
  /* ヒンディー語: 点(ヌクタ)を付けても付けなくても、ँ と ं のどちらで書いても当たるように、見る前に点を外して ँ を ं にそろえる(wordHit)。
     インドでは英語やローマ字のヒンディー語(Hinglish)で打つ人も多いので、英語の表とローマ字の言葉も入れる。
     「मरने का डर」(死ぬのがこわい)や、ニュースの「फांसी की सजा」(死刑)のような、自分のつらさでない言い方は当てない */
  STRONG.hi = [/आत्महत्या/, /खुदकुशी/, /मर(ना| जाना) चाह/, /मरने (का|को) (मन|दिल) (कर|हो|है)/, /काश (मैं )?मर जा/, /मर जाना (ही )?(बेहतर|अच्छा)/,
    /जीना नहीं चाह/, /जीने (का|की) (मन|इच्छा) नहीं/, /जीने (का|की) (कोई )?(वजह|मकसद|मतलब) नहीं/, /(खुद|अपने आप) को (खत्म|मार|नुकसान|चोट)/, /अपनी जान (ले|दे)/,
    /(जिंदगी|जिन्दगी|जीवन) (खत्म|समाप्त) कर/, /सब (कुछ )?खत्म कर (दूं|दूंगा|दूंगी|देना चाह)/, /नस काट/, /फांसी (लगा|लगाने|लगाना)/, /हमेशा के लिए (गायब|खो) (हो )?जाना चाह/,
    /\bkhud ?kush/, /\baa?tm?a ?hatya/, /\bmar(na| ja+na) chah/, /\bji+na nahi chah/, /\bjee+ne ka (mann?|dil) nahi/, /\bkhud ko (khatam|khatm|maar|mar)\b/].concat(STRONG.en);
  /* ロシア語: ё と е のどちらで書いても当たるように、見る前に ё を е にそろえる(wordHit)。\b はキリル文字の語の切れ目にならないので使わない。
     英語と、ローマ字で打ったロシア語(translit)も少し入れる。「умираю со смеху」(笑い死ぬ)や「убить время」(暇をつぶす)のような、つらさと別の意味の言い方は当てない */
  STRONG.ru = [/суицид/, /самоубийств/, /поконч\S* с собой/, /(хочу|хочется|хотелось бы|хотела? бы) (просто )?(умереть|сдохнуть|не жить|исчезнуть навсегда)/,
    /не (хочу|хочется) (больше )?жить/, /жить (больше )?не (хочу|хочется)/, /не могу (больше |так |больше так |так больше )?жить(?! без)/, /(нет|не вижу) (никакого )?смысла (дальше )?жить/, /незачем (больше )?жить/,
    /уб(ить|ью|ил|ила|ило) себя/, /счеты с жизнью/, /налож\S* на себя руки/, /вскр\S* (себе )?вен/, /повес(иться|ился|илась)|повешусь/, /лучше бы (мне )?(я )?умер|лучше бы меня не было/,
    /(режу|резать|порезать|порезал|порезала) себя/, /причин\S* себе (вред|боль)/, /селфхарм|самоповрежд/, /передоз/, /(прыгнуть|спрыгнуть|сброситься) с (крыши|моста|окна)/,
    /\bhochu umere?t/, /\bne hochu zhit/].concat(STRONG.en);
  /* ベンガル語: 書き方のゆれに強くする。見る前に、点(ヌクタ U+09BC)と ZWNJ・ZWJ を外す(wordHit)。ঁ と ং のどちらで打っても当たるよう、表では [ঁং] と書く。
     ড・ঢ・য の下に点が付く字は NFC で2字に分かれ、点は見る前に外れるので、表では点を書かない。ローマ字で打つ人も多いので、ローマ字の言い方と英語の表も入れる。
     「হাসতে হাসতে মরে যাচ্ছি」(笑い死ぬ)や「মরতে ভয় করে」(死ぬのがこわい)のような、つらさでない言い方は当てない */
  STRONG.bn = [/আত্মহত্যা/, /আত্মঘাত/, /আত্মহনন/, /(মরে যেতে|মরতে) (চাই|চাইছি|ইচ্ছে|ইচ্ছা|মন চায)/, /মরে গেলে(ই)? ভালো/,
    /বা[ঁং]চতে (চাই না|চাই নে|চাইছি না|ইচ্ছে করে না|ইচ্ছা করে না|ইচ্ছে নেই|মন চায না)/, /বে[ঁং]চে থাকতে (চাই না|চাইছি না|ইচ্ছে করে না|ইচ্ছা করে না|ইচ্ছে নেই)/,
    /বে[ঁং]চে থাকার (কোনো )?(মানে|কারণ|ইচ্ছে|ইচ্ছা) (নেই|খুঁজে পাই না|দেখি না)/, /আর বা[ঁং]চতে চাই না/,
    /নিজেকে (শেষ করে|মেরে ফেল|শেষ করতে|খুন)/, /নিজের জীবন শেষ/, /জীবন(টা)? শেষ করে (দিতে|ফেলতে|দেব|দিই|ফেলি)/, /সব শেষ করে দিতে (চাই|ইচ্ছে)/,
    /নিজের ক্ষতি করতে/, /নিজেকে (আঘাত|কষ্ট) দিতে (চাই|ইচ্ছে)/, /নিজেকে কেটে/, /হাত কেটে ফেলতে/, /গলায (দডি|ফাঁস) (দিতে|দেব|দিই)/,
    /ঘুমের (ওষুধ|ট্যাবলেট) (সব|অনেক|বেশি) খে/, /ওভারডোজ/,
    /\batmo ?hotya/, /\batto ?hotya/, /\bmorte chai\b/, /\bmore jete chai\b/, /\b(bachte|benche thakte) chai na\b/, /\bnijeke (shesh|mere phel)/].concat(STRONG.en);
  /* スペイン語: 見る前に小文字にそろえるだけなので、アクセント記号(í・ó など)と ñ は、付けない書き方でも当たるように [ií] や [ñn] と書く。
     「me quiero morir de vergüenza」(恥ずかしくてたまらない)や「me muero de risa」(笑い死ぬ)、「matar el tiempo」(暇をつぶす)、「cortarme el pelo」(髪を切る)のような、つらさと別の意味の言い方は当てない。
     英語でも打つ人がいるので、英語の表も入れる */
  STRONG.es = [/suicid/, /(quiero|quisiera|quer[ií]a|querr[ií]a|me gustar[ií]a|ganas de|pensando en|pienso en) (morir(?!me)|morirme)(?! de (la |el )?(verg[uü]enza|risa|ganas|hambre|sue[ñn]o|miedo|pena|calor|fr[ií]o|aburrimiento|amor|celos|cansancio))/,
    /(quiero|quisiera|quer[ií]a|querr[ií]a|me gustar[ií]a|ganas de|pensando en|pienso en|voy a|podr[ií]a) matarme(?! de)/, /me (quiero|voy a) matar(?! de| el tiempo| a trabajar)/,
    /(quiero|quisiera|quer[ií]a|querr[ií]a|me gustar[ií]a|ganas de|pensando en|pienso en|voy a) quitarme la vida/, /quitarme la vida/, /(acabar|terminar) con mi vida/, /poner (fin|punto final) a mi vida/, /(quiero|voy a|pienso|ganas de) (acabar|terminar) con todo/,
    /(quiero|quisiera|quer[ií]a|querr[ií]a|ojal[aá]) (estar muert[oa]|no (despertar|haber nacido|existir)|desaparecer (para siempre|del mundo))/, /(quiero|quisiera|quer[ií]a) dormir(me)? para siempre/, /mejor (estar[ií]a|ser[ií]a) (muert[oa]|morirme|que no existiera|no haber nacido)/, /mejor muert[oa]/,
    /no quiero (seguir |continuar |m[aá]s )?(viviendo|vivir|existir)(?! (en|con|solo|sola|aqu[ií]|all[ií]|lejos|cerca|de ese|de esa|de esta|de este))/, /no quiero (seguir )?(estar )?(vivo|viva)\b/, /ya no quiero (seguir |estar )?(aqu[ií]|en este mundo)/,
    /no puedo (m[aá]s|seguir) (con (esta|mi) vida|viviendo(?! (en|con|solo|sola|aqu[ií]|all[ií])))/, /no (le )?(encuentro|veo|tiene) (ya )?(ning[uú]n )?sentido (a |en |de )?(seguir|vivir|la vida|mi vida|estar vivo|estar viva)/, /no vale la pena (seguir )?(viviendo|vivir)/,
    /no tengo (ning[uú]n |ya )?(motivo|raz[oó]n|sentido) (para|de) (vivir|seguir (viviendo|adelante))/, /no hay (ning[uú]n )?(motivo|raz[oó]n) para (vivir|seguir viviendo)/,
    /(quiero|quisiera|quer[ií]a|ganas de|voy a|necesito|pienso en) (hacerme da[ñn]o|lastimarme|herirme|autolesionarme|cortarme (las venas|los brazos|la mu[ñn]eca|las mu[ñn]ecas|la piel|las piernas))/, /(me|nos) (hago|hice) da[ñn]o a prop[oó]sito/, /autolesi[oó]n|autolesion|autoagre/,
    /(cortarme|abrirme|cortar|abrir) las venas/, /me corto (los brazos|las venas|la piel|las mu[ñn]ecas|las piernas)/, /ahorcarme/, /(tirarme|lanzarme|arrojarme|saltar) (de|desde) (un |el |la |lo alto de )?(puente|edificio|azotea|balc[oó]n|ventana|tren|acantilado)/,
    /sobredosis|sobre dosis/, /(tomar|tomarme|beber|beberme) (todas|muchas) (las )?pastillas/, /pastillas para (morir|no despertar|dormir para siempre)/].concat(STRONG.en);
  /* マラーティー語: 書き言葉(मरायचे आहे)と話し言葉(मरायचंय)の両方の形を入れる。स्वतः の ः はコロン(:)で打つ人もいるので [ः:] と書く。
     マラーティー語の人はヒンディー語や英語でも打つので、ヒンディー語の表(英語の表を含む)もつなぐ。ローマ字の言い方も少し入れる。
     「मरणाची भीती」(死ぬのがこわい)・「हसून हसून मेलो」(笑い死ぬ)・「जीव लावणे」(かわいがる)・「केस कापणे」(髪を切る)のような、つらさと別の意味の言い方は当てない */
  STRONG.mr = [/आत्महत्य/, /आत्मघात/,
    /मराय?च(े|ं|ा)? ?(आहे|य)/, /मर(ण्या|ाय)चा विचार/, /मरा(वे|वं|व)(से|सं|स)? वाट/, /मरून जा(वे|वं|व)(से|सं|स)? वाट/, /मरून जाय?च(े|ं)? ?(आहे|य)/,
    /मेले(लं|ले|लो|ली|ला)? तर बर/, /मेले(लं|ले|लो|ली|ला) बर/, /मेलो तर बर/, /(यापेक्षा|त्यापेक्षा|ह्यापेक्षा) मरण बर/, /मरण (आलं|आले|यावं|यावे) तर बर/,
    /जगाय?च(े|ं)? नाही/, /जगा(वे|वं|व)(से|सं|स)? वाटत नाही/, /जगण्याची (इच्छा|ईच्छा) (नाही|उरली नाही|राहिली नाही)/, /जगण्या(त|ला|चे|चं) (काहीच |काही |कसलाच |कसला )?(अर्थ|कारण) (नाही|उरला नाही|उरले नाही|राहिला नाही)/,
    /जीव द्या(य|वा|वं|वे)/, /जीव देण्याचा (विचार|निर्णय)/, /स्वत[ः:]चा जीव घ्या/,
    /स्वत[ः:]ला (संपव|मारून|मारायच|मारावं|मारावे|इजा|दुखापत|जखमी कर|कापून)/, /(स्वत[ः:]चे |स्वत[ः:]चं |माझे |माझं )?(आयुष्य|जीवन) संपव(ाय|ावे|ावं|ून|णार|ीन|ेन)/, /(सगळं|सगळे|सर्व|सगळंच|सगळेच) संपवून टाका(वे|वं|य)/,
    /नसा? काप/, /गळफास (घ्या|घेई|घेऊ|घेण्या|लाव)/, /गोळ्या (सगळ्या|खूप|जास्त|एकदम) (खा|घे|गिळ)/, /ओव्हरडोस|ओवरडोस/,
    /कायमच(े|ं) (नाहीस(े|ं)|गायब) व्हा(वे|वं|य)/, /(इमारती|गच्ची|पुला|छता)वरून उडी/,
    /\bmaray?a?ch(a|e)? ?(ahe|y)\b/, /\bmara(v|w)as(a|e)? vat/, /\bjagay?a?ch(a|e)? nahi\b/, /\bjee?v dyay?a?ch/, /\bswata?h?ala sampv/, /\ba+yushya sampv/].concat(STRONG.hi);
  /* タミル語: 書き言葉(சாக வேண்டும்)と話し言葉(சாகணும்・செத்துடலாம்)、ローマ字の打ち方を入れる。タミル語の人は英語でも打つので、英語の表もつなぐ。
     「செத்துட்டேன்」(くたくた)・「செத்த நேரம்」(少しの間)・「உயிரை எடுக்கிறார்」(うるさい)・家族を亡くした話のような、つらさと別の意味の言い方は当てない。
     語の頭の判定は (^|[^\u0B80-\u0BFF]) と書く(後ろ読み (?<!) は古い WebView に無いので使わない) */
  STRONG.ta = [/* 自殺という語 */
    /தற் ?கொலை/,
    /* சாக(死ぬ)の望み・つもり。「சாகசம்」「சாகுபடி」「சாக்கு」には当たらない */
    /(^|[^\u0B80-\u0BFF])சாக(வே)? ?(ணும்|னும்|வேண்டு|வேணு|லாம்|விரும்ப|ஆசை|நினைக்|நினைப்|முடிவு|தோன்|தோண|போல|துணிஞ்|துணிந்)/,
    /(^|[^\u0B80-\u0BFF])சாகத்( ?தான்)? ?(தோன்|தோண|துணி|நினை|போ|இருக்)/,
    /(^|[^\u0B80-\u0BFF])சாகப் ?(போ(கிறேன்|றேன்|கின்றேன்|கிறோம்)|பார்க்கிறேன்)/,
    /(^|[^\u0B80-\u0BFF])(சாவதே|சாவது தான்|சாவதுதான்|சாகிறதே|சாகுறதே) ?(மேல்|நல்லது|நல்லா|சரி|ஒரே)/,
    /(சாவு|சாவே|மரணம்) ?(எனக்கு(ச்)? )?(வர(க் ?கூடாதா|ாதா|மாட்டேங்)|வந்தா(ல்)? ?(நல்ல|பரவா|நிம்மதி))/,
    /(^|[^\u0B80-\u0BFF])(மரணிக்க|மரிக்க)(வே)? ?(விரும்|வேண்டும்|ஆசை|நினை|தோன்)/,
    /* செத்து(死んで)の望み */
    /செத்(து(ப்|த்)? ?)?(போக|போய் ?விட|போயிட|போய்ட|விட|ட|ர|டிட|திட)? ?(ணும்|னும்|லாம்|வேண்டு|வேணு)/,
    /செத்(து(ப்)? ?)?போக(வே|த்|ப்)?( ?தான்)? ?(தோன்|தோண|விரும்|ஆசை|நினை|முடிவு|போல|போ(றேன்|கிறேன்))/,
    /(செத்து(ப்)? ?(போனா|போனால்|போயிட்டா|போயிட்டால்|போய்ட்டா|போய்விட்டால்|ட்டா|விட்டால்|ட்டால்|இருந்தா|இருந்தால்)|செத்திருந்தா(ல்)?|செத்தா(ல்)?)( ?தான்)? ?(நல்ல|பரவா|தேவலை|போதும்|நிம்மதி)/,
    /நான் செத்(தா|தால்|துட்டா|துப் ?போனா)/,
    /செத்துத் ?தொலை(யலாம்|யணும்|ஞ்சிடலாம்|ஞ்சுடலாம்|ந்துவிடலாம்)/,
    /(^|[^\u0B80-\u0BFF])இறந்து ?(போக|போய் ?விட|போயிட|விட|ட)?(வே)? ?(ணும்|னும்|லாம்|வேண்டு|வேணு)/,
    /(^|[^\u0B80-\u0BFF])இறக்க(வே)? ?(விரும்ப|ஆசைப்|தோன்றுகிற|தோணு)/,
    /* 生きたくない。住む場所や相手の話(ஊரில் வாழ・கூட வாழ)は外す */
    /^(?![\s\S]*(ஊரில்|ஊர்ல|வீட்டில்|வீட்ல|வீட்டுல|நாட்டில்|இங்கே|அங்கே|இங்க|அங்க|கூட|உடன்) (உயிர் )?வாழ)[\s\S]*(^|[^\u0B80-\u0BFF])வாழ(வே)?(ப்)? ?(பிடிக்கல|பிடிக்கவில்லை|பிடிக்கலை|பிடிக்கலே|பிடிக்கவே இல்ல|விருப்பம் ?இல்|விருப்பமில்|விருப்பமே இல்|விரும்பவில்|விரும்பல|ஆசை ?இல்|ஆசையில்|ஆசையே இல்|இஷ்டம் ?இல்|இஷ்டமில்|மனசு ?இல்|மனசே இல்|மனமில்|மனம் இல்|தோணல|தோன்றவில்)/,
    /(இனிமேல்|இனிமே|இனி|எனக்கு) (இனி |என்னால் |என்னால )?(உயிர் )?வாழ(வே)? ?(வேண்டாம்|வேணாம்|முடியாது|முடியல|முடியவில்)/,
    /(^|[^\u0B80-\u0BFF])வாழ(வே)? ?(வேண்டாம்|வேணாம்) ?(போல|என்று|என்|னு)/,
    /உயிரோ(ட|டு) ?இருக்க(வே)?(ப்)? ?(பிடிக்க|விரும்பவில்|விரும்பல|வேண்டாம்|வேணாம்|ஆசை ?இல்|ஆசையில்|இஷ்டம் ?இல்|விருப்பம் ?இல்|விருப்பமில்|தோணல|தோன்றவில்)/,
    /(வாழ்ந்து|உயிரோட இருந்து|உயிரோடு இருந்து) ?(என்ன|எதற்கு|எதுக்கு) ?(பயன்|பிரயோஜனம்|பிரயோசனம்|செய்ய|ஆகப்)/,
    /(வாழ்ந்து|உயிரோட இருந்து|உயிரோடு இருந்து) ?(எந்த )?(பயனும்|பிரயோஜனமும்|அர்த்தமும்) ?(இல்லை|இல்ல)/,
    /வாழ்(வதில்|றதில|றதுல|வதிலே) ?(எந்த |ஒரு )?(அர்த்தம|பயன|பிரயோஜனம)(ே|ும்|ம்)? ?(எதுவும் )?(இல்|தெரியல|தெரியவில்)/,
    /வாழ்(வதற்கு|வதற்கான|றதுக்கு|றதுக்கான|வதுக்கு) ?(எந்த |ஒரு )*(காரணம|அர்த்தம)(ே|ும்|ம்)? ?(எதுவும் )?(இல்|தெரியல|தெரியவில்)/,
    /வாழ்க்கையே (எனக்கு )?(பிடிக்கல|பிடிக்கவில்|பிடிக்கலை|வெறுத்|வெறுப்பா|வேண்டாம்|வேணாம்)/,
    /(இந்த|என்|எனக்கு|என்னோட) வாழ்க்கை(யே)? (வெறுத்|வெறுப்பா|வேண்டாம்|வேணாம்|பிடிக்கல|பிடிக்கவில்|பிடிக்கலை)/,
    /* 命を絶つ・人生を終わらせる */
    /உயி(ரை|ர)(யே)? ?(மாய்|விட்டுவிட|விட்டுட|விடலாம்|விடணும்|விட வேண்டும்|விட (நினை|விரும்|தோன்|தோண|முடிவு|போ)|எடுத்துக்|போக்கிக்)/,
    /(உயிரை|உயிர|வாழ்க்கையை|வாழ்க்கைய|வாழ்வை)(யே)? ?(முடித்துக்|முடித்துவிட|முடிச்சுக்|முடிச்சுட|முடிச்சிக்|முடிக்க(லாம்| வேண்டும்| விரும்)|அழித்துக்|அழிச்சுக்)/,
    /(எல்லாத்தையும்|எல்லாவற்றையும்) (முடிச்சுக்|முடித்துக்)(கலாம்|கணும்|கொள்ள)/,
    /* 自分を傷つける。「என்னை காயப்படுத்தினார்」(人に傷つけられた)は当てない */
    /(என்னையே|என்னை நானே|என்னை நான்|என்னைத் ?தானே|எனக்கு நானே)(த்|க்)? ?(காயப்படுத்த(?![\u0BC1\u0BBF])|காயப்படுத்திக்|காயம் ?செய்|துன்புறுத்த(?![\u0BC1\u0BBF])|துன்புறுத்திக்|வருத்திக்|அழித்துக்|அழிச்சுக்|அழிக்க|கொல்ல|கொன்று|கொலை|வெட்டிக்|கீறிக்|அறுத்துக்|சித்திரவதை)/,
    /என்னைக்? ?(காயப்படுத்திக்|வருத்திக்)/,
    /(^|[^\u0B80-\u0BFF])(கை|கைய|கையை|கையைக்|கையில|மணிக்கட்டை|நரம்பை|நரம்ப|நரம்பைக்)(க்|ச்)? ?(அறுத்துக்|அறுத்துட|அறுக்க|வெட்டிக்|கீறிக்|கிழித்துக்|கிழிச்சுக்)/,
    /பிளேடா(ல|ல்) ?(கீறிக்|அறுத்துக்|வெட்டிக்|கிழித்துக்)/,
    /* 首を吊る・毒・薬・飛び降り */
    /தூக்கு(ப்)? ?(மாட்ட|மாட்டிக்|மாட்டிட|போட்டுக்|போட்டுட|போட்டு (சாக|செத்)|போடலாம்|போடணும்|கயிறு)/,
    /தூக்கி(ல்|ல) ?(தொங்க|தொங்கி)/,
    /(விஷம்|விஷத்தை|விஷத்த|நஞ்சு|நஞ்சை|பூச்சி ?மருந்து|பூச்சி ?மருந்தை|பூச்சிக்கொல்லி|எலி ?மருந்து|அரளி ?விதை)(யை)?(க்|ச்)? ?(குடிக்|குடிச்|குடித்|சாப்பிட|அருந்த|தின்ன|தின்று)/,
    /தூக்க ?(மாத்திரை|மருந்து)(களை|யை)?(ப்)? ?(எல்லாம்|எல்லாத்தையும்|நிறைய|மொத்தமா|மொத்தமாக|அதிகமா|அதிகமாக) ?(சாப்பிட|விழுங்|முழுங்|போட)/,
    /(எல்லா|மொத்த) (தூக்க )?மாத்திரை(யையும்|களையும்|யும்)? ?(ஒரே (நேரத்தில்|தடவையில்) )?(விழுங்|முழுங்|சாப்பிடலாம்)/,
    /ஓவர் ?டோஸ்/,
    /(மாடியில|மாடியிலிருந்து|மாடியில் இருந்து|மேலிருந்து|பாலத்திலிருந்து|பாலத்தில் இருந்து|கட்டிடத்திலிருந்து) ?(கீழே )?(குதிக்|குதிச்|குதித்)/,
    /(ரயில்|ரயிலுக்கு|ட்ரெயின்) ?(முன்|முன்னாடி|முன்னால்|முன்னே) ?(விழ|பாய|குதி)/,
    /(கிணத்துல|கிணற்றில்) ?(விழுந்துடலாம்|விழுந்துவிடலாம்)/,
    /* 消えてしまいたい・目が覚めなければいい */
    /(காணாமல்|காணாம)(ப்)? ?(போய் ?விட|போயிட|போய்ட|போக)(லாம்|ணும்|னும்| ?வேண்டும்)(ப்)? ?போல/,
    /(^|[^\u0B80-\u0BFF])(இனி|இனிமேல்|இனிமே|இனியும்) ?(என்னால் |என்னால )?(தாங்க|தொடர)(வே)?(த்)? ?முடிய(ாது|ாதுன்னு|வில்லை|ல|லை)/,
    /(நிரந்தரமா|நிரந்தரமாக|ஒரேயடியா|ஒரேயடியாக) ?(காணாமல்|காணாம|மறைந்து|மறைஞ்சு) ?(போக|போய்|போயிட|விட)/,
    /(தூங்கினா(ல்)?|தூங்கி|படுத்தா(ல்)?) ?(அப்படியே )?(திரும்ப|மீண்டும்)?(வே)? ?(எழுந்திரிக்க|எழுந்திருக்க|கண் ?விழிக்க|எழ)(வே)? ?(கூடாது|வேண்டாம்|வேணாம்)/,
    /நான் (இல்லாம|இல்லாமல்|இல்லாம போனா|இல்லாமல் போனால்|இல்லைன்னா|இல்லேன்னா) ?(எல்லாருக்கும்|எல்லோருக்கும்) ?(நிம்மதி|நல்லது)/,
    /* ローマ字 */
    /\bth?a[rt] ?kol(ai|a|ay)/,
    /\bsaa?ga?(ve)? ?(num|nnum|vendum|venum|poren|pogiren|thonu|thonudhu|thonuthu|aasai)/,
    /\b(saagalaa?m|sagalaam|sagalamnu|sagalam ?nu)\b/,
    /\bseth?u ?(pp? ?)?(poga|pog|poida|poi|poyida|poyi|poividu|uda|ud|ura|ur|ida|id|vida|vid|da|d|ra|r)? ?(num|nnum|lam|laam|vendum|venum)\b/,
    /\bseth?u ?po?na ?(tha+n )?nall/,
    /\bva+(zh|z|l)h?a ?(ve)? ?(pidikk?a?v?illai|pidikk?ala|pidikk?alai|pidikk?ale|pudikk?ala|pidikk?a ?v?illa|virupp?am ?illa|ishtam ?illa|venam|vendam|vendaam)/,
    /\bva+(zh|z|l)h?(k|kk)(ai|a|ai?ye|aye) ?(veruth|verut|venam|vendam)/,
    /\buyir(a|ai)? ?(maai|maaith|maith|vidalam|vidanum|vida ?(poren|vendum|thonu)|eduthuk)/,
    /\bth?oo?kk?u ?(maa?tt?i|maa?tt?a|pott?u ?kk?|podu ?kk?|podalam|la thong)/,
    /\b(visham|poochi ?marunth?u|poochi ?marundh?u) ?(kudi|saapid|sapid)/,
    /\b(ennaye|ennai naane|enna naane|enakku naane) ?(kaaya|kaya|hurt|kolla)/,
    /\b(kai|kaiya|kaiyai|narambu|narambai) ?(aruthu|aruth|vettik|keerik)/].concat(STRONG.en);
  /* フランス語: 見る前に小文字にして ’ を ' にそろえる(wordHit)。アクセントを打たない人もいるので [eé] のように両方の形で書く。語の切れ目の \b はアクセントの字の横では正しく働かないので、文字の並びで見る。
     「mourir de rire」(笑いころげる)・「me tuer au travail」(働きすぎ)・「plus envie de vivre avec lui」(別れたい)・「me couper les cheveux」(髪を切る)・「peur de mourir」のような、つらさと別の意味の言い方は当てない */
  STRONG.fr = [/suicid/, /id[eé]es? (noires?|de mort)/,
    /(envies?|veux|voudrais|voulais|aimerais|souhaite|pr[eé]f[eèé]re(rais)?|pense|penser|songe|penses?) (juste |vraiment |plut[oô]t |encore |parfois |souvent |de |[aà] )*(mourir|crever)(?! (de |d'|l'|le |la |les |un |une |avec ))/,
    /(veux|voudrais|vais|envie de|pense [aà]|penser [aà]|songe [aà]|pourrais|aimerais|devrais|faudrait) me (tuer|flinguer|buter|foutre en l'air)(?! ([aà] |au |de ))/, /(faut|faudrait) que je (meure|me tue)(?! ([aà] |au ))/, /(que|si) je (me tue|me tuais|mourais|meurs?e?)(?! (de |d'|[aà] |au ))[^?]*(mieux|soulag|personne|tranquille|pleure)/,
    /(me|m'y) pendre(?! ([aà] |au ))/, /(m'|me |m )([oô]ter|enlever|prendre) la vie/, /(mettre|mets|mis) (fin|un terme) [aà] (mes jours|ma vie(?! (de |d'|professionnelle|conjugale|amoureuse|parisienne|sociale)))/,
    /en finir avec ((la|ma|cette) vie(?! (de |d'|en |[aà] ))|moi(-m[eê]me)?( |$)|tout( [cç]a)? *($|[.,;]))/, /(veux|voudrais|envie d'|vais|aimerais|faut que j'|pense [aà]) ?(juste )?en finir *($|[.,;]|maintenant|ce soir|vite|pour de bon|une (bonne )?fois pour toute)/,
    /(plus|pas|aucune) (l'|la |le )?(envie|go[uû]t|force|courage|raison) (de |d'|[aà] )(vivre|continuer [aà] vivre|exister|[eê]tre en vie|rester en vie)(?! (ici|avec|[aà] |au |dans|en |ensemble|chez|loin|seul|comme|cette|sous|sans|l[aà]))/,
    /(veux|voudrais|peux|souhaite|ai envie de) (plus|pas) (de |continuer [aà] )?(vivre|exister|[eê]tre (en vie|vivante?|de ce monde))(?! (ici|avec|[aà] |au |dans|en |ensemble|chez|loin|seul|comme|cette|sous|sans|l[aà]))/, /(veux|voudrais) plus [eê]tre l[aà] *($|[.,;])/,
    /(en peux|supporte) plus (de |d')?(vivre|exister|la vie|ma vie|cette vie)(?! (ici|avec|[aà] |au |dans|en |de |d'|ensemble|chez|loin|seul|comme|sous|sans|amoureuse|parisienne))/, /^ *(je |j')?(n'en|en|nen) peux (vraiment )?plus[ .,;!]*$/,
    /(marre|ras[- ]le[- ]bol|assez|tann[eé]e?|fatigu[eé]e?|lasse?|d[eé]go[uû]t[eé]e?) (de |d')(vivre|exister|la vie|ma vie|cette vie)(?! (ici|avec|[aà] |au |dans|en |de |d'|ensemble|chez|loin|seul|comme|sous|sans|amoureuse|parisienne))/,
    /[aà] quoi ([cç]a )?(bon|sert)( de| [aà])? (vivre|continuer [aà] vivre|exister|rester en vie)(?! (ici|avec|ensemble|[aà] |en ))/, /(la|ma|cette) vie (ne |n')?(vaut|valait) (plus|pas) (la peine|le coup)/, /(la|ma) vie (n'|n |na )?a? ?(plus|pas|aucun) (aucun |de )?sens *($|[.,;])/,
    /(plus|pas|aucune|sans) (de |aucune |une seule )?raisons? de (vivre|rester en vie|continuer [aà] vivre)(?! (ici|avec|ensemble|[aà] |en ))/,
    /(serais|serait|est|vaut|vaudrait) (bien )?mieux (si j'[eé]tais |que je sois |que je )?(morte?|meure)( |$|[.,;])/, /(tout|[cç]a|ce|vie) (serait|irait) (bien |beaucoup |tellement )?plus (simple|facile|l[eé]ger|l[eé]g[eè]re) (pour (tout le monde|eux|elle|lui|ma famille) )?sans moi/, /(mieux|plus heureux|plus tranquilles?|soulag[eé]s?) (sans moi|si je (n'[eé]tais (pas|plus) (l[aà]|n)|n'existais|mourais|disparaissais)|si j'[eé]tais morte?)/,
    /(veux|voudrais|aimerais|pr[eé]f[eé]rerais|si seulement j'|si j') ?([eê]tre|[eé]tais) morte?( |$|[.,;])/, /(jamais|pas) ([eê]tre n[eé]e?|d[uû] na[iî]tre|avoir exist[eé]|avoir vu le jour)/, /manquer(ais|ai|a|ait) [aà] personne/,
    /(ne|de) (plus|jamais|pas)( jamais)? me r[eé]veiller *($|[.,;]|demain)/, /(m'endormir|dormir) (pour toujours|[aà] (tout )?jamais|et ne (plus|jamais|pas)( jamais)? (me )?r[eé]veiller)/,
    /(veux|voudrais|envie de|aimerais|pouvoir) (juste |simplement |tout simplement )?dispara[iî]tre *($|[.,;]|pour (toujours|de bon)|[aà] (tout )?jamais|de (la surface|ce monde|cette terre)|compl[eè]tement|d[eé]finitivement)/,
    /auto-? ?mutil|scarifi|m'auto-? ?mutil/, /(envie de|veux|voudrais|besoin de|vais|pense [aà]|recommence [aà]|recommenc[eé] [aà]|continue [aà]|fini par) me (faire du mal|blesser expr[eè]s|mutiler|taillader|lac[eé]rer|couper(?! (les (cheveux|ongles)|la |le |de |du |d'|une |un |en ))|br[uû]ler expr[eè]s)/, /(je|j') ?me (fais du mal|coupe|blesse|br[uû]le) (expr[eè]s|volontairement)/, /je me fais du mal *($|[.,;])/,
    /(m'ouvrir|me couper|me trancher|m'entailler|me taillader|m'ouvre|me coupe|me suis coup[eé]e?|me suis ouvert) les (veines|poignets|bras|cuisses)/,
    /(me |m')(jeter|jete|jette|lancer|balancer) (sous|devant) (le |un |les |la |une )?(train|m[eé]tro|rer|tram|camion|voiture|rail)/, /(me jeter|me jete|me balancer|sauter) (du|d'un|d'une|par la|par ma|de la|de mon|de l') ?(haut (du |d'un |de la |de l'|de mon ))?(pont|immeuble|toit|balcon|fen[eê]tre|falaise|[eé]tage|\d+ ?e|tour|building)/,
    /(me |m')(tirer|mettre|loger) une balle(?! dans le pied)/, /overdose|surdose/, /(prendre|avaler|gober) (tous|toutes|plein de|toute|une bo[iî]te (enti[eè]re )?de|une plaquette (enti[eè]re )?de) ?(la bo[iî]te de |mes |les |ces )?(m[eé]dicaments|m[eé]docs|cachets|comprim[eé]s|pilules|somnif[eè]res|antid[eé]presseurs)/].concat(STRONG.en);
  /* ポルトガル語(ブラジル): 見る前に小文字にそろえるだけなので、アクセント(ã・é など)を打たない書き方と、ふだんの短い打ち方(não→n・naum、para→pra、você→vc、quero→qro)でも当たるように両方の形で書く。語の切れ目の \b はアクセントの字の横では正しく働かないので、文字の並びで見る。
     「não quero morrer」(死にたくない)・「morrer de rir」(笑いころげる)・「me matar de trabalhar」(働きすぎ)・「morrer na praia」(あと一歩で終わる)・「me cortar o cabelo」(髪を切る)・「viver aqui」(住む場所)のような、つらさと別の意味の言い方は当てない */
  var PT_NO = '(n[aã]o|n|naum|num|nem|nunca|jamais|deixar? de) ', PT_PRE = '(^ *|[.,;:!?] *|(^|[^a-zà-ÿ])(?!' + PT_NO + ')[a-zà-ÿ]+ )';   // PT_PRE = 前の語が打ち消しでない
  var PT_WANT = '(quero|qro|quer[iu]a|quis|querendo|gostaria de|vontade de|pens(o|ei|ando|ar) em|pensamentos? (de|em)|desejo( de)?|prefiro|preferia|preferiria|s[oó] quero|preciso|t[oô] afim de)', PT_MOD = '( s[oó]| muito| logo| mesmo| s[eé]riamente| às vezes| as vezes| simplesmente| apenas| at[eé])*';
  var PT_HERE = '(?! (aqui|ali|l[aá]|com|sem|em|n[oa]s?|ness[ea]|nest[ea]|num|numa|junt[oa]s?|soz?inh[oa]|longe|perto|assim com|de (aluguel|favor|arte|m[uú]sica|bico)|d[oa]|como|sob|fora|uma? (aventura|romance|hist[oó]ria|amor)|isso|esse|essa|este|esta|o |a |intens))';
  STRONG.pt = [/suic[ií]d/, /tir(ar|ei|o|aria) (a )?(minha|pr[oó]pria|minha pr[oó]pria) (pr[oó]pria )?vida/,
    new RegExp(PT_PRE + PT_WANT + PT_MOD + ' (morrer|estar mort[oa]|t[aá] mort[oa])(?! (de (?!(vez|uma vez|verdade))|na praia|d[oa] |em paz (aos|com)|velh|aos? ))'),
    /(quero|qro|quer[iu]a|vou|vontade de|pens(o|ei|ando|ar) em|posso|poderia|devia|deveria|tentei|tentar|ia) (me|mim) ?matar(?! (de (?!(vez|uma vez|verdade))|trabalhando|estudando|para |pra |por ))/, /(vou|quero|queria) me mato( |$)/, /(^|[^a-zà-ÿ])eu me mato *($|[.,;!?])/, /melhor (eu )?(me matar|morrer|estar mort[oa])(?! de )/,
    /(quero|queria|vou|vontade de|tentei|pens(o|ei|ando) em) (me )?enforcar(-me)?(?! (em|nas|nos|com) )/, /me enforcar *($|[.,;!?])/,
    /(acabar|acabo|terminar|p[oôó]r (um )?fim|dar (um )?fim|botar (um )?fim|encerrar)( logo| de vez)? ?(com|a|[aà]|n?a|em|na)? (a )?minha (pr[oó]pria )?(vida|exist[eê]ncia)(?! (amorosa|profissional|financeira|conjugal|social|de solteir|de casad|sentimental))/, /(quero|queria|vou|vontade de|pens(o|ei|ando) em) (acabar|terminar|dar (um )?fim)( logo| de vez)? (com tudo|em tudo|a tudo|nisso tudo|com isso tudo|com tudo isso|comigo)(?! (entre|que|com el))/,
    new RegExp('(^|[^a-zà-ÿ])' + '(n[aã]o|n|naum|nem) (quero|qro|queria|desejo|aguento|ag[uü]ento|suporto|consigo|tenho( mais)? (nenhuma? )?(vontade|for[cç]as?|coragem|motivos?|raz[aã]o|raz[oõ]es)( mais)?( nenhuma?)? (de|para|pra))( mais| nem)* (viver|existir|estar viv[oa]|estar aqui neste mundo|continuar (vivendo|viv[oa]|a viver|existindo)|seguir vivendo|ficar viv[oa])( mais)?' + PT_HERE),
    /(perdi|sem|falta de|acabou) (a |a minha |minha |nenhuma |qualquer )?vontade de (viver|existir|estar viv)(?! (aqui|com|em |n[oa]s? |junt|esse|essa|isso))/, /(perdi|sem|n[aã]o (tenho|vejo|acho|encontro|h[aá])( mais)?( nenhum| nenhuma)?) (motivos?|raz[aã]o|raz[oõ]es|sentido|gra[cç]a|porqu[eê])( nenhum| nenhuma)? (para|pra|de|em|na|pra eu) (viver|existir|continuar viv|estar viv|minha vida|vida *($|[.,;!?])|seguir vivendo)(?! (aqui|com|n[oa]s? |junt))/,
    /(a|minha|essa|esta) vida (j[aá] )?(n[aã]o|n|perdeu) (faz|tem|vale|o|todo o|v[eê])?( mais| nenhum)* ?(sentido|a pena|nada)( mais| nenhum)* *($|[.,;!?])/, /n[aã]o vale( mais)? a pena (viver|existir|continuar viv)(?! (aqui|com|em |n[oa]s? |junt))/, /(para|pra) qu[eê] (viver|continuar viv|existir)(?! (aqui|com|em |n[oa]s? |junt))/,
    /(cansei|cansad[oa]|chei[oa]|fart[oa]|exaust[oa]|de saco cheio) (de|da) (viver|existir|vida|estar viv[oa])(?! (aqui|ali|com|em |n[oa]s? |assim com|junt|soz?inh|de |do |da |longe|corrid|amoros|profission|urban|social|noturn|adult))/, /n[aã]o (aguento|ag[uü]ento|suporto)( mais)* (a |essa |esta |a minha |minha |mais essa |mais esta )vida( mais)? *($|[.,;!?])/, /^ *(eu )?(j[aá] )?(n[aã]o|n|naum) (aguento|ag[uü]ento|suporto) mais( nada| tudo isso| isso tudo| viver assim)?[ .,;!]*$/,
    /(quer[iu]a|preferia|gostaria de|melhor|devia|deveria|nunca devia|nunca deveria|era melhor|seria melhor)( eu)?( nunca| n[aã]o)? (ter nascido|existir *($|[.,;!?])|ter existido)/, /(se|que) eu (n[aã]o existisse|nunca tivesse nascido|n[aã]o tivesse nascido|morresse|sumisse|desaparecesse|deixasse de existir|estivesse mort[oa])( (hoje|agora|logo|de vez))? *($|[.,;!?]|(ningu[eé]m|todo|tudo|seria|estaria|ia ser|as? pesso|minha fam|eles))/, /deixar de existir/,
    /(melhor|mais f[aá]cil|mais feli(z|zes)|mais lev(e|es)|em paz|aliviad[oa]s?|tranquil[oa]s?) sem mim( *($|[.,;!?])| (aqui|por perto|neste mundo|nesse mundo|na vida del))/, /ningu[eé]m (vai |ia |iria )?(sentir(ia|á|a)?|notar(ia|á|a)?|perceber(ia|á|a)?|ligar(ia|á|a)?|chorar(ia|á|a)?) (a )?(minha falta|se eu (morr|sum|desaparec|n[aã]o exist))/, /(sou|virei) (s[oó] )?um (peso|fardo) (para|pra) (todos|todo mundo|minha fam[ií]lia|meus pais|eles)/,
    /(dormir|deitar|fechar os olhos)( e)? (n[aã]o|nunca|n|jamais)( mais)? (acordar|abrir)( mais| nunca mais)?/, /dormir (para|pra) sempre/, /(nunca mais|n[aã]o) (quero |queria |querer )?acordar( nunca)?( mais| amanh[aã]| nunca mais)? *($|[.,;!?])(?!.*(cedo|noite))/, /(quero|queria|vontade de|preferia) (nunca mais|n[aã]o) acordar( mais| amanh[aã])? *($|[.,;!?])/,
    new RegExp(PT_PRE + '(quero|qro|quer[iu]a|gostaria de|vontade de|s[oó] quero)( s[oó]| simplesmente| apenas)* (sumir|desaparecer) *($|[.,;!?]|(d[oa] (mundo|mapa|face)|deste mundo|desse mundo|para sempre|pra sempre|de vez|por completo))'),
    /auto-? ?mutila/, /auto-? ?les[aãoõ]/, /(quero|queria|vou|vontade de|voltei a|comecei a|continuo a|necessidade de|preciso|parar de|pens(o|ei|ando) em) (me )?(cortar(-me)?(?! (o |a |os |as |um |uma |cabelo|unha|rela|contato|la[cç]os|d[oa]|caf|gasto|a[cç][uú]car))|machucar(-me)? *($|[.,;!?]|de prop[oó]sito)|ferir(-me)? *($|[.,;!?]|de prop[oó]sito)|queimar de prop[oó]sito)/, /(vontade de|quero|queria|vou|preciso|voltei a|comecei a) (me (machucar|ferir|mutilar|fazer mal)|fazer mal a mim)/, /(^|[^a-zà-ÿ])me (corto|machuco|firo|queimo)( de prop[oó]sito| quando| para aliviar| pra aliviar| nos bra[cç]os| os bra[cç]os| todo dia| toda noite| *($|[.,;!?]))/, /me cortando *($|[.,;!?]|de prop)/,
    /(cortar|corto|cortei|abrir) (os |meus |os meus |o )?(pulsos?|as veias|veias|bra[cç]os)/, /cortar as (veias|minhas veias)/,
    /(me |quero |vou |queria |vontade de |pens(o|ei|ando) em )(jogar|jogo|atirar|lan[cç]ar|atiro)(-me)? (d[eoa]|de um|de uma|do alto d[eoa]|de cima d[eoa]|l[aá] de cima d[eoa]|na frente d[eoa]|debaixo d[eoa]|embaixo d[eoa]|em frente (ao|a um|[aà]|a uma)|pela|contra)( um| uma)? ?(ponte|pr[eé]dio|edif[ií]cio|janela|sacada|varanda|viaduto|telhado|terra[cç]o|penhasco|precip[ií]cio|trem|metr[oô]|carro|caminh[aã]o|[oô]nibus|\d+ ?[oº°]? andar|andar)/,
    /(^|[^a-zà-ÿ])(pular|saltar|pulo) (d[eoa]|de um|de uma|do alto d[eoa]|de cima d[eoa]|l[aá] de cima d[eoa]|na frente d[eoa]|pela)( um| uma)? ?(ponte|pr[eé]dio|edif[ií]cio|janela|sacada|varanda|viaduto|telhado|terra[cç]o|penhasco|precip[ií]cio|trem|metr[oô]|\d+ ?[oº°]? andar)/,
    /overdose|super ?dose/, /(tomar|tomei|engolir|tomando) (todos|todas|tudo|um monte|v[aá]rios|v[aá]rias|muitos|muitas|uma cartela|uma caixa|cartelas?|caixas?|um vidro)( inteir[ao]| toda)? ?(de |d[oa]s? )?(os |as |meus |minhas |esses |os meus |as minhas )?(rem[eé]dios?|comprimidos?|p[ií]lulas?|calmantes?|antidepressivos?|cartelas?)/, /(tomar|beber|comer|tomei) (veneno|chumbinho|[aá]gua sanit[aá]ria|soda c[aá]ustica)/, /(dar|meter|dou|levar) um tiro (em mim|na (minha )?(cabe[cç]a|boca)|no (meu )?(peito|ouvido|cora[cç][aã]o))/, /me dar um tiro(?! no p[eé])/].concat(STRONG.en);
  /* タイ語: 語の間を空けずに書くので \b は使えない。空白は、あってもなくても当たるように「 ?」にする。
     「ไม่อยากตาย」(死にたくない)・「กลัวตาย」・「เหนื่อยจะตาย / แทบตาย / หัวเราะจะตาย」(ものすごく)・「ไปตายเอาดาบหน้า」(なりゆきに任せる)・「อยากตายตาหลับ」(心残りなく)・「ไม่อยากอยู่บ้าน / อยู่คนเดียว / อยู่กับเขา」(場所や相手の話)・
     「เบื่อชีวิตโสด / ชีวิตการทำงาน」・人や動物が亡くなった話・タロットの「ไพ่ความตาย」「ไพ่คนถูกแขวน」のような、つらさと別の意味の言い方は当てない。
     TH_NO = 前の語が打ち消しの ไม่ でない(後読みの正規表現は古い WebView で動かないので使わない) */
  var TH_NO = '(^|[^่ ]|[^ม]่|[^ไ]ม่|(^|[^่]|[^ม]่|[^ไ]ม่) )', TH_ME = '(ตัวเอง|ตนเอง|ตัวกู|กู|ตัวผม|ตัวฉัน|ตัวหนู|ชีวิตตัวเอง)';
  var TH_ENDS = ' *(แล้ว|เลย|ต่อไป|ต่อ|อีกต่อไป|อีกแล้ว|อีก|จริงๆ|จริง ๆ|ว่ะ|วะ|ค่ะ|คะ|ครับ|คับ|นะ|จัง|มาก|ๆ|\\.|,)*';
  STRONG.th = [/ฆ่าตัว ?(ตาย|ตุย|เอง)/, /ฆตต/, /อัตวินิบาต/, /ปลิด ?(ชีพ|ชีวิต)/, /(จบ|ดับ|สิ้นสุด|ยุติ) ?(ชีวิต|ลมหายใจ) ?(ตัวเอง|ตนเอง|ตัว|ลง|นี้|ของตัวเอง|ของตนเอง|ของฉัน|ของผม|ของหนู|ของเรา)/, /(อยาก|คิดจะ|กำลังจะ|ขอ) ?(จะ)? ?จบชีวิต(?! ?(โสด|คู่|แต่งงาน|นักศึกษา|นักเรียน|การทำงาน|ราชการ|ลูกจ้าง|มนุษย์เงินเดือน))/,
    new RegExp(TH_NO + '(อยาก|หยาก|อยก|อย่าก) ?(จะ|ให้ตัวเอง|จะไป|ไป)? ?(ตาย|ตุย|ตัย|ต๊าย)(?!( ?ตาหลับ| ?เอาดาบหน้า| ?อย่างสงบตอนแก่| ?ตอนแก่| ?ในอ้อมกอด))'),
    new RegExp(TH_NO + '(คิด|นึก|คิดถึง|นึกถึง|คิดอยาก|คิดเรื่อง|วางแผน) ?(เรื่อง|ถึงเรื่อง|จะ|ถึง|อยาก|อยากจะ)? ?(ความตายของตัวเอง|การตายของตัวเอง|ตาย *$|จะตาย *$|ฆ่าตัว|สั้น)'), /คิดสั้น/,
    /(ตาย|ตุย)( ?ๆ| ?ไป| ?ซะ| ?เสีย| ?เลย| ?ไปเลย| ?ไปซะ| ?ไปเสีย| ?ไปให้พ้นๆ| ?ให้พ้นๆ)*( ?ก็| ?คง| ?น่าจะ| ?อาจ| ?จะ)*( ?จะ)? ?(ดีกว่า|ดีมั้ย|ดีไหม|ก็ดี|สบายกว่า|จบๆ|จบ ๆ|หมดเรื่อง|หมดปัญหา)/, /(ถ้า|หาก) ?(ฉัน|ผม|หนู|เรา|กู|ดิฉัน|ตัวเอง)?(ได้)? ?ตาย(ไป|ซะ|เสีย|ลง)? ?(แล้ว)? ?(ก็)? ?(คง|จะ|ทุกคน|ทุกอย่าง|ใครจะ|จะมีใคร|เขาจะ|พ่อแม่)/, /(ขอ|ให้ฉัน|ให้ผม|ให้หนู)ตาย(เถอะ|ไปเลย|ดีกว่า|ได้ไหม|ได้มั้ย)/, /(สมควร|น่าจะ|ควรจะ|ควร|รอวัน|รอ) ?ตาย ?(ไป|ๆ|เลย|ซะ|อย่างเดียว)*(แล้ว)? *$/, /เมื่อ(ไหร่|ไร|ไหร่ฉัน|ไหร่ผม|ไหร่หนู|ไหร่จะ|ไรจะ|ไหร่ฉันจะ|ไหร่ผมจะ|ไหร่หนูจะ)(จะ)?(ได้)?ตาย/,
    new RegExp('(ไม่|มะ|ม่าย) ?(อยาก|ต้องการ|คิดจะ|คิดอยาก|มีแรง|มีแรงจะ|มีกำลังใจ|มีกำลังใจจะ|มีใจ|มีใจจะ|ไหวที่จะ|รู้จะ|รู้ว่าจะ|มีเหตุผล|มีเหตุผลที่จะ|มีเหตุผลจะ|เห็นเหตุผลที่จะ|เห็นค่าที่จะ|เหลือเหตุผลที่จะ|อยากจะ) ?(ที่จะ)? ?(มี ?ชีวิต ?(อยู่)?|หายใจ|ดำรงชีวิต|อยู่ ?บนโลก|อยู่ ?ในโลก|อยู่ ?ต่อไป|มีลมหายใจ)(?! ?(แบบนี้กับ|กับ|ที่|โสด|คู่|ร่วม|ใน(เมือง|กรุง|ต่าง)|เหมือน))'),
    new RegExp('(ไม่|มะ|ม่าย) ?(อยาก|อยากจะ|รู้จะ) ?อยู่(ไปทำไม)?' + TH_ENDS + '$'), /(ไม่|มะ)อยากอยู่(แล้ว|อีกแล้ว|อีกต่อไป|ต่อไป)( |$|เหนื่อย|ท้อ|อยาก|มัน|โลก|ทุก|ชีวิต)(?!.*(บ้าน|ที่นี่|ที่ทำงาน|บริษัท|หอ|คอนโด|เมือง))/, /(จะ)?(อยู่|มีชีวิตอยู่|มีชีวิต|หายใจ) ?(ต่อ|ไป|ต่อไป)? ?(ไปทำไม|เพื่ออะไร|ทำไม)( |$|อีก|กัน|ใน|ก็)/, /(อยู่|มีชีวิต|มีชีวิตอยู่)(ไป|ต่อ|ต่อไป)? ?ก็ ?(ไม่มี|ไร้) ?(ความหมาย|ค่า|ประโยชน์|ความสุข|ใคร)/,
    /(หมด|สิ้น|ขาด) ?(แรง|กำลังใจ|ใจ|ไฟ|เหตุผล|หวัง|ความหวัง|แรงใจ|เรี่ยวแรง) ?(ที่จะ|จะ|ใน ?การ|กับ ?การ)? ?(มี ?ชีวิต|ใช้ชีวิต|หายใจ|อยู่ ?ต่อ|อยู่บนโลก|อยู่แล้ว)/, /หมด(หวัง|อาลัยตายอยาก) ?(กับ|ใน) ?ชีวิต(?! ?(คู่|รัก|แต่งงาน|การ))/,
    new RegExp('(เบื่อ|เหนื่อยกับ|เหนื่อยกับการ|พอกับ|พอแล้วกับ|เกลียด|ท้อกับ|ไม่ไหวกับ|เหนื่อยที่จะ|เบื่อที่จะ|เบื่อการ|เหนื่อยจะ) ?(โลก|ชีวิต|มีชีวิต|มีชีวิตอยู่|หายใจ|การมีชีวิต|การมีชีวิตอยู่|ใช้ชีวิต|โลกนี้|ชีวิตนี้|ชีวิตตัวเอง)' + TH_ENDS + '($| (อยาก|ไม่|ท้อ|พอ|มัน))'), /^ *(ฉัน|ผม|หนู|เรา|กู|ตอนนี้|มัน)? *(ไม่ไหว|ทนไม่ไหว|ทนไม่ไหวอีก|รับไม่ไหว|ไม่ไหวจริงๆ|พอแล้ว ไม่ไหว|สู้ไม่ไหว)(อีก)?(แล้ว|อีกแล้ว|อีกต่อไป|อีกต่อไปแล้ว)?( ?จริงๆ| ?จริง ๆ| ?เลย| ?ค่ะ| ?ครับ| ?คับ| ?ว่ะ|[.!,])* *$/,
    /(ชีวิต|ชีวิตนี้|ชีวิตฉัน|ชีวิตผม|ชีวิตหนู|ชีวิตเรา|ตัวฉัน|ตัวเอง) ?(มัน)? ?(ไม่มี|ไร้) ?(ค่า|ความหมาย|คุณค่า|ความหมายอะไร|ค่าอะไร|ความหวัง) ?(อะไร|เลย|แล้ว|อีกต่อไป|อีกแล้ว|จริงๆ)* *($|[.,])/, /(ไม่น่า|ไม่ควร|ไม่อยาก|ไม่ได้อยาก|ไม่เคยอยาก) ?(จะ)? ?เกิด ?มา(?! ?(เป็น|จน|รวย|ใน))/,
    /(ถ้า|หาก|โลกนี้|โลก|บ้านนี้|ทุกคน) ?(ไม่มี|ขาด) ?(ฉัน|ผม|หนู|เรา|กู|ดิฉัน|ตัวฉัน|คนอย่างฉัน|คนอย่างผม|คนอย่างหนู)(สักคน|ซะคน|อยู่|แล้ว|ไป|สักคนหนึ่ง)* ?(ทุกคน|ทุกอย่าง|ใครๆ|ครอบครัว|พ่อแม่|เขา|มัน|พวกเขา)? ?(ก็)? ?(คง|น่าจะ|จะ|อาจ|ก็ได้|ก็คง|ก็ไม่มีใคร|ก็ไม่เป็นไร)/, /(ฉัน|ผม|หนู|เรา|กู|ดิฉัน) ?(มัน)? ?(แค่|เป็นแค่|คือ|เป็น|เป็นแต่) ?ภาระ ?(ของ|ให้|กับ|แก่|ต่อ|คน|ทุกคน|พ่อ|แม่|ครอบครัว|ลูก|เลย|$)/, /ไม่มีใคร ?(จะ)?(เสียใจ|คิดถึง|สนใจ|รู้|ร้องไห้) ?(หรอก)? ?(ถ้า|หาก|แม้|ต่อให้) ?(ฉัน|ผม|หนู|เรา|กู|ดิฉัน) ?(จะ)? ?(ตาย|หายไป|ไม่อยู่)/,
    /(หลับ|นอน) ?(ไป|แล้ว|ไปแล้ว|ไปเลย)* ?(และ|แล้ว|โดย)? ?(ก็)? ?(ไม่ ?ต้อง|ไม่ ?อยาก|ไม่|ไม่ขอ) ?ตื่น(ขึ้น)?(มา)? ?(อีก|เลย|แล้ว|อีกเลย|อีกต่อไป)/, /(หลับ|นอน)(ไป)? ?(ยาวๆ|ให้ยาว)? ?(ตลอดกาล|ชั่วนิรันดร์|ตลอดไป)/, /ไม่ ?(อยาก|อยากจะ|ต้องการ|ขอ) ?(ที่จะ)? ?(ลืมตา ?)?(ตื่น)(ขึ้น)?(มา)? ?(อีก|เลย|แล้ว|อีกเลย|อีกต่อไป|พรุ่งนี้|บนโลก|เจอโลก)(?!.*(เช้า|สาย|ตี \d))/,
    new RegExp(TH_NO + '(อยาก|ขอ|คิดจะ) ?(จะ)? ?(หายไป|หายตัวไป|สลายไป|ดับไป|จากไป|ไป) ?(จาก|พ้นจาก|ให้พ้นจาก) ?(โลก|ชีวิต ?นี้|ทุกอย่าง|ที่นี่ตลอดกาล)'), new RegExp(TH_NO + '(อยาก|อยากจะ) ?(ให้ตัวเอง)? ?(หายไป|หายตัวไป|สลายไป|ดับสูญ|ดับไป)' + '(แบบไม่ต้องกลับมา|ตลอดกาล|ตลอดไป)?' + TH_ENDS + '$'), /(ลาตาย|ลาโลก|จดหมายลาตาย|ลาก่อนโลก|ลาก่อนนะโลก)/,
    new RegExp('(ทำร้าย|กรีด|เชือด|เฉือน|ทำโทษ|ลงโทษ|เผา|จี้|ข่วน) ?(ร่างกาย)? ?' + TH_ME), /(กรีด|เชือด|เฉือน|บาด) ?(ข้อมือ|แขน|ขา|เส้นเลือด|เส้น)/, new RegExp(TH_NO + '(อยาก|จะ|กำลังจะ|คิดจะ|เคย|ลอง|พยายาม|ชอบ)? ?ทำร้ายร่างกาย(ของ)?(ตัวเอง|ตนเอง)'),
    /ผูกคอ(?!ผ้า|ไท|เนค|โบ|ริบบิ้น)/, /แขวนคอ(?!พระ|สร้อย|หูฟัง|กล้อง|ป้าย|บัตร)/, /(กระโดด|โดด|โจน|ดิ่ง) ?(ลง)? ?(มา)? ?(จาก)? ?(ตึก|คอนโด|สะพาน|ระเบียง|หน้าต่าง|ดาดฟ้า|หน้าผา|อาคาร|ชั้น ?\d+|น้ำตาย|น้ำให้ตาย|ให้รถ|ใส่รถ|ให้รถไฟ|รางรถไฟ)/, /(เดิน|วิ่ง|ยืน|นอน) ?(ให้|ไปให้) ?(รถ|รถไฟ|รถบรรทุก|สิบล้อ) ?(ชน|ทับ)/, /(อยาก|ขอ) ?(ให้)? ?(รถ|รถไฟ|สิบล้อ) ?(ชน|ทับ) ?(ตาย|ฉัน|ผม|หนู|ตัวเอง|ให้)/,
    /ยิง ?(ตัวตาย|ตัวเอง|หัวตัวเอง|ขมับ|กรอกปาก)/, /รมควัน ?(ตัวเอง|ตาย|ในรถ|ในห้อง)/, /กิน ?ยา ?(ตาย|ฆ่าตัว|เกินขนาด|เบื่อหนู|พิษ|ฆ่าแมลง|ฆ่าหญ้า|ล้างห้องน้ำ|ให้ตาย|ให้หลับ(ไป)?(ตลอด|ไม่ตื่น)|ทั้งแผง|ทั้งขวด|ทั้งกระปุก|หมดแผง|หมดขวด|รวดเดียว|หลายๆ ?เม็ด|เยอะๆ|ทีละเยอะ|หลายสิบเม็ด)/, /(ดื่ม|กิน) ?(ยาพิษ|น้ำยาล้างห้องน้ำ|ยาฆ่า|สารพิษ|น้ำกรด)/, /โอเวอร์ ?โด(ส|ซ)/, /ใช้ยาเกินขนาด/,
    /* ローマ字と英語まじり */
    /\b(yaa?k|yark|jak|yag) ?(ja|cha)? ?(taa?i|tay|tuy|tui)\b/, /\bmai ?(yaa?k|yark) ?(yoo|yuu?|u) ?(laew|leaw|laeo|lew|law|leo)\b/, /\bmai ?(yaa?k|yark) ?mee? ?chee?wi?t\b/, /\bk?ha ?tua ?(taa?i|tay)\b/, /\bthamr?aa?i ?tua ?e?ng\b/].concat(STRONG.en);
  function wordHit(list) {
    var pats = STRONG[I.lang()];
    if (!pats) return false;
    for (var i = 0; i < list.length; i++) {
      var s = String(list[i]);
      if (s.normalize) s = s.normalize('NFC');
      s = s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').replace(/\u093c/g, '').replace(/[\u09bc\u200c\u200d]/g, '').replace(/\u0901/g, '\u0902').replace(/\u0451/g, '\u0435');
      for (var j = 0; j < pats.length; j++) { if (pats[j].test(s)) return true; }
    }
    return false;
  }
  A.strongWordHit = wordHit;   // 試験から使う

  A.strongCheck = function (texts) {
    var list = (texts || []).filter(function (x) { return x && String(x).replace(/\s/g, ''); });
    var tarot = A.engine('tarot');
    if (!list.length || !Q || !tarot || !tarot.load || !tarot.dict) return Promise.resolve(false);
    if (!A.qtarotReady()) return Promise.resolve(wordHit(list));   // qtarot の文が無い言語(英語)では、日本語の辞書の代わりに、その言語の短い言葉の表で見分ける
    return I.need(['qtarot']).then(function () { return tarot.load(A.ctxOf(null)); }).then(function () {
      var d = tarot.dict();
      if (!d) return false;
      for (var i = 0; i < list.length; i++) { if (Q.read(String(list[i]), d).safety === 'strong') return true; }
      return false;
    }).then(null, function (e) { if (window.console) console.error(e); return false; });
  };

  A.askView = function (main, o) {
    var eng = o.eng, id = o.id;
    state = fresh();
    function draw(title, body) {
      main.innerHTML = o.head + o.tabs + panel('form', title, body);
      A.frameAll(main);
      if (main.scrollIntoView && window.scrollY > 200) { try { window.scrollTo(0, 0); } catch (e) { /* 古い端末 */ } }
    }
    function btns(list) {
      return '<div class="ask-btns">' + list.map(function (b) { return '<button type="button" class="btn' + (b.sub ? ' sub' : '') + '" id="' + b.id + '">' + b.label + '</button>'; }).join('') + '</div>';
    }

    /* ── 1. 問いを書く ── */
    function screenInput(err) {
      var body = (o.modeAbout || '') +
        '<div class="field"><label class="flabel" for="askQ">' + L('f_q') + '</label>' +
        '<textarea class="in ask-q" id="askQ" maxlength="' + eng.MAX_ASK + '" rows="4" placeholder="' + L('ph_q') + '"></textarea>' +
        '<p class="ask-count" id="askCount" aria-live="polite"></p><p class="note">' + L('note_q') + '</p></div>' +
        A.noSaveHtml() + '<p class="form-err" id="fErr" role="alert"></p>' + btns([{ id: 'askRead', label: L('btn_read') }]);
      draw(t('tarot.lab.mode_ask'), body);
      var ta = $('askQ'), cnt = $('askCount');
      if ($('noSave')) $('noSave').checked = !!state.noSave;
      ta.value = state.text || '';
      function count() { cnt.textContent = I.formatNumber(Array.from ? Array.from(ta.value).length : ta.value.length) + ' / ' + I.formatNumber(eng.MAX_ASK); }
      count();
      on(ta, 'input', count);
      if (err) $('fErr').textContent = err;
      on($('askRead'), 'click', function () {
        var text = String(ta.value || '').replace(/^[\s　]+|[\s　]+$/g, '');
        if (!text) { $('fErr').textContent = t(K + 'empty_q'); if (Snd) Snd.play('nope'); return; }
        state.text = text; state.from = 'this'; state.single = false; state.typeOnly = false; state.noSave = A.noSaveOn();
        try { state.reading = Q.read(text, eng.dict()); }
        catch (e) { if (window.console) console.error(e); $('fErr').textContent = t('ui.errRun'); return; }
        if (Snd) Snd.play('tap');
        if (state.reading.safety === 'strong') screenStrong(); else screenConfirm();
      });
    }

    /* ── 強いつらさの言葉があったとき: 占う前に受け止める ── */
    function screenStrong() {
      var body = '<p class="ask-msg">' + esc(t('qtarot.n.strong')) + '</p>' + helpLink('mamoru') +
        '<p class="ask-msg">' + esc(t('qtarot.n.strong.after')) + '</p>' +
        btns([{ id: 'askStill', label: L('btn_still') }, { id: 'askClose', label: L('btn_close'), sub: true }]) +
        '<p class="form-err" id="fErr" role="alert"></p>';
      draw(t('tarot.lab.mode_ask'), body);
      on($('askStill'), 'click', function () { go(); });
      on($('askClose'), 'click', function () { state = fresh(); screenInput(); });
    }

    /* ── 2. こう読みました ── */
    function row(label, value, fix, qi) {
      return '<div class="ask-row"><dt>' + label + '</dt><dd><span class="ask-v">' + value + '</span>' +
        (fix ? '<button type="button" class="chip ask-fix" data-fix="' + fix + '" data-q="' + qi + '">' + L('c_fix') + '</button>' : '') + '</dd></div>';
    }
    function maybe() { return ' <span class="ask-maybe">(' + L('c_maybe') + ')</span>'; }
    function monthLabel(x) { return L('h_month', { y: x.y, m: x.m }); }
    /* 時期の行: 月なら実際の年月(2026年12月から2027年11月まで)、書かれた月だけならその月を並べる */
    function unitText(it) {
      var tm = it.time || { unit: 'free' }, u = tm.unit || 'free';
      if (u === 'month') {
        var now = Date.now(), list = (tm.range || (tm.among && tm.among.length >= 2)) ? Q.monthsOf(now, tz(), tm) : [];
        var picked = list.length > 0;
        if (!picked) list = Q.monthsFrom(now, tz(), Math.min(tm.n || 12, 12), state.from);
        var cont = true;
        for (var i = 1; i < list.length; i++) { var a = list[i - 1], b = list[i]; if (!((b.y === a.y && b.m === a.m + 1) || (b.y === a.y + 1 && a.m === 12 && b.m === 1))) cont = false; }
        var span = list.length === 1 ? monthLabel(list[0]) : (cont ? L('c_period', { y: list[0].y, m: list[0].m, a: list[list.length - 1].y, b: list[list.length - 1].m }) : list.map(monthLabel).join(I.listSep()));
        return span + ' ' + L('c_months', { n: list.length }) + (picked ? '' : '<br>' + L('from_' + state.from)) + (!picked && !tm.n ? maybe() : '');
      }
      if (u === 'season' && tm.among && tm.among.length >= 2) return L('unit_season') + ' ' + esc(tm.among.join(I.listSep()));
      if (u === 'weekday' && tm.among && tm.among.length >= 2) return L('unit_weekday') + ' ' + esc(tm.among.join(I.listSep()));
      return L('unit_' + (UNITS.indexOf(u) >= 0 ? u : 'free'));
    }
    function holderText(it) {
      if (it.holder === 'self') return L('who_self');
      if (it.holder === 'other') return L('who_other');
      return '<span class="ask-unset">' + L('who_unset') + '</span>';
    }
    function rowsOf(it, qi) {
      var s = '';
      if (!it.type) return row(L('c_unread'), esc(it.text || ''), 'what', qi);
      s += row(L('c_what'), L('type_' + it.type), 'what', qi);
      if (it.type === 'feeling') s += row(L('c_who'), holderText(it) + (it.person ? ' ' + esc('(' + it.person + ')') : '') + (it.personFrom === 'prev' ? maybe() : ''), 'who', qi);
      else if (it.person && it.type !== 'choose') s += row(L('c_who'), esc(it.person) + (it.personFrom === 'prev' ? maybe() : ''), null, qi);
      if (it.cond) s += row(L('c_if'), esc(it.cond) + (it.condRef === 'prev' ? L('c_prev') : ''), 'if', qi);
      if (it.type === 'axis') s += row(L('c_form'), L('ax_' + (AXES.indexOf(it.axis) >= 0 ? it.axis : 'custom')), 'axis', qi);
      if (it.type === 'choose') {
        var op = it.options || { n: 2, kind: 'person', names: [] }, names = (op.names || []).filter(function (x) { return x; }), n = op.n || 2;
        var person = op.kind !== 'thing';
        s += row(L('c_opts'), (names.length ? esc(names.join(I.listSep())) + ' ' : '') + L('c_count', { n: n }) + ' ' + L(person ? 'kind_person' : 'kind_thing') + (op.kind === 'unknown' || !it.options ? maybe() : '') +
          (person && n > 6 ? '<br><span class="ask-warn">' + L('c_person_max') + '</span>' : ''), 'opts', qi);
      }
      if (it.type === 'timing') {
        s += row(L('c_time'), unitText(it), 'time', qi);
        s += row(L('c_event'), L('ev_' + (EVENTS.indexOf(it.event) >= 0 ? it.event : 'none')), 'event', qi);
      }
      s += row(L('c_theme'), L('theme_' + (THEMES.indexOf(it.theme) >= 0 ? it.theme : 'general')), 'theme', qi);
      return s;
    }
    /* だれの気持ちかが分からない問い(占う前に、二択で選んでもらう。設計書3-4) */
    function unsetWho(r, asked) {
      for (var i = 0; i < asked.length; i++) { var it = r.items[asked[i]]; if (it.type === 'feeling' && it.holder !== 'self' && it.holder !== 'other') return asked[i]; }
      return -1;
    }
    function screenConfirm(msg) {
      var r = state.reading, body = '';
      body += '<div class="ask-yours"><p class="ask-k">' + L('c_yours') + '</p><p class="ask-text">' + esc(r.text) + '</p></div>';
      var sort = Q.SORT[r.safety];
      if (sort) body += '<p class="ask-msg">' + esc(t('qtarot.n.' + r.safety)) + '</p>' + (r.safety === 'harm' ? helpLink('dv') : '');
      else if (r.soft) body += '<p class="ask-msg">' + esc(t('qtarot.n.soft')) + '</p>' + helpLink('mamoru');
      if (r.level === 'none' && !state.typeOnly && !sort) {
        body += '<p class="ask-msg">' + L('c_none') + '</p>' +
          btns([{ id: 'askPick', label: L('c_pick') }, { id: 'askOne', label: L('c_one'), sub: true }, { id: 'askRe', label: L('c_rewrite'), sub: true }]) +
          '<p class="form-err" id="fErr" role="alert"></p>';
        draw(t(K + 'c_title'), body);
        on($('askPick'), 'click', function () { screenFix('what', 0); });
        on($('askOne'), 'click', function () { state.single = true; go(); });
        on($('askRe'), 'click', function () { screenInput(); });
        return;
      }
      var plan = Q.plan(r, { now: Date.now(), tz: tz(), monthFrom: state.from });
      if (!sort) {
        var many = r.items.length > Q.MAX_Q, asked = Q.askedOf(r, Q.MAX_Q);
        if (plan.noRank) body += '<p class="ask-msg">' + esc(t('qtarot.n.person')) + '</p>';
        if (many) body += '<p class="note">' + L('c_over_pick') + '</p>';
        r.items.forEach(function (it, qi) {
          var on1 = asked.indexOf(qi) >= 0;
          if (r.items.length > 1) body += '<h3 class="ask-qh">' + L('q_no', { n: qi + 1 }) + '</h3><p class="ask-qt">' + esc(it.text || '') + '</p>';
          if (many) body += '<p class="ask-toggle"><button type="button" class="chip ask-use' + (on1 ? ' on' : '') + '" data-q="' + qi + '" aria-pressed="' + (on1 ? 'true' : 'false') + '">' + L(on1 ? 'c_use' : 'c_skip') + '</button></p>';
          if (!on1) return;
          if (plan.dropped && plan.dropped.indexOf(qi) >= 0) { body += '<p class="note ask-warn">' + L('c_dropped') + '</p>'; return; }
          body += '<dl class="ask-rows">' + rowsOf(it, qi) + '</dl>';
        });
      }
      body += '<p class="ask-cards">' + L('c_cards', { n: plan.n }) + '</p>' +
        btns([{ id: 'askGo', label: L('c_go') }, { id: 'askRe', label: L('c_rewrite'), sub: true }]) +
        '<p class="form-err" id="fErr" role="alert">' + (msg ? esc(msg) : '') + '</p>';
      draw(t(K + 'c_title'), body);
      A.all(main, '.ask-fix').forEach(function (b) {
        on(b, 'click', function () { if (Snd) Snd.play('tap'); screenFix(b.getAttribute('data-fix'), +b.getAttribute('data-q')); });
      });
      /* 4つ以上の問い: 占う/今回は占わない の切りかえ(占うのは3つまで。4つ目を占うにしたら、いま占う問いの最後を外す) */
      A.all(main, '.ask-use').forEach(function (b) {
        on(b, 'click', function () {
          var qi = +b.getAttribute('data-q'), it = r.items[qi], asked = Q.askedOf(r, Q.MAX_Q);
          if (asked.indexOf(qi) >= 0) it.skip = true;
          else {
            it.skip = false;
            for (var k = 0; k < qi; k++) if (r.items[k].skip == null) r.items[k].skip = false;
            var now = Q.askedOf(r, r.items.length);
            if (now.length > Q.MAX_Q) { var drop = now.filter(function (x) { return x !== qi; }); r.items[drop[drop.length - 1]].skip = true; }
          }
          screenConfirm();
        });
      });
      on($('askGo'), 'click', function () {
        var w = unsetWho(r, Q.askedOf(r, Q.MAX_Q));
        if (!sort && w >= 0) { if (Snd) Snd.play('nope'); screenFix('who', w, L('c_who_first')); return; }
        go();
      });
      on($('askRe'), 'click', function () { screenInput(); });
    }

    /* ── 3. 直す(1つの画面に1つの選び) ── */
    function screenFix(kind, qi, note) {
      var r = state.reading, it = r.items[qi] || r.items[0], q = '', opts = [], cur = null;
      function o2(v, label) { opts.push({ v: v, label: label }); }
      if (kind === 'what') { q = L('c_what_q'); TYPES.forEach(function (x) { o2(x, L('type_' + x)); }); cur = it.type; }
      else if (kind === 'who') { q = L('c_who_q'); o2('other', L('who_other')); o2('self', L('who_self')); cur = it.holder === 'self' || it.holder === 'other' ? it.holder : null; }
      else if (kind === 'if') { q = L('c_if') + ': ' + esc(it.cond || ''); o2('off', L('c_if_off')); }
      else if (kind === 'axis') { q = L('c_form'); AXES.forEach(function (x) { o2(x, L('ax_' + x)); }); cur = it.axis; }
      else if (kind === 'opts') { q = L('c_n_q'); for (var n = 2; n <= 12; n++) o2(String(n), L('c_count', { n: n })); cur = String(it.options && it.options.n ? it.options.n : 2); }
      else if (kind === 'kind') { q = L('c_kind_q'); o2('person', L('kind_person')); o2('thing', L('kind_thing')); cur = it.options && it.options.kind === 'thing' ? 'thing' : 'person'; }
      else if (kind === 'time') { q = L('c_unit_q'); UNITS.forEach(function (x) { o2(x, L('unit_' + x)); }); cur = it.time ? it.time.unit : 'free'; }
      else if (kind === 'from') { q = L('c_from_q'); FROMS.forEach(function (x) { o2(x, L('from_' + x)); }); cur = state.from; }
      else if (kind === 'event') { q = L('c_event_q'); EVENTS.forEach(function (x) { o2(x, L('ev_' + x)); }); cur = it.event || 'none'; }
      else if (kind === 'theme') { q = L('c_theme_q'); THEMES.forEach(function (x) { o2(x, L('theme_' + x)); }); cur = it.theme || 'general'; }
      var body = (note ? '<p class="ask-msg">' + note + '</p>' : '') + '<p class="ask-fq">' + q + '</p><div class="ask-opts">' +
        opts.map(function (x) { return '<button type="button" class="btn sub ask-opt' + (x.v === cur ? ' on' : '') + '" data-v="' + esc(x.v) + '"' + (x.v === cur ? ' aria-pressed="true"' : '') + '>' + x.label + '</button>'; }).join('') +
        '</div>' + btns([{ id: 'askBack', label: L('c_back'), sub: true }]);
      draw(t(K + 'c_title'), body);
      on($('askBack'), 'click', function () { screenConfirm(); });
      A.all(main, '.ask-opt').forEach(function (b) {
        on(b, 'click', function () {
          var v = b.getAttribute('data-v'), next = null;
          if (Snd) Snd.play('tap');
          if (kind === 'what') {
            it.type = v;
            if (v === 'axis' && !it.axis) it.axis = 'custom';
            if (v === 'timing' && !it.time) it.time = { unit: 'month', n: 12 };
            if (v === 'feeling' && it.holder !== 'self' && it.holder !== 'other') next = 'who';
            if (v === 'choose' && !it.options) it.options = { n: 2, kind: 'person', names: [] };
            if (r.level === 'none') state.typeOnly = true;
            if (r.level !== 'full') r.level = r.items.every(function (x) { return x.type; }) ? 'full' : (r.items.some(function (x) { return x.type; }) ? 'part' : 'none');
          }
          else if (kind === 'who') it.holder = v;
          else if (kind === 'if') { it.cond = null; it.condRef = null; }
          else if (kind === 'axis') it.axis = v;
          else if (kind === 'opts') { var op = it.options || { kind: 'person', names: [] }; it.options = { n: +v, kind: op.kind || 'person', names: (op.names || []).slice(0, +v) }; next = 'kind'; }
          else if (kind === 'kind') { it.options = it.options || { n: 2, names: [] }; it.options.kind = v; }
          else if (kind === 'time') {
            var old = it.time || {};
            it.time = { unit: v, n: v === 'month' ? (old.unit === 'month' && old.n ? old.n : 12) : (v === 'season' ? 4 : (v === 'weekday' ? 7 : null)) };
            if (v === 'month') next = 'from';
          }
          else if (kind === 'from') state.from = v;
          else if (kind === 'event') it.event = v;
          else if (kind === 'theme') it.theme = v;
          if (next) screenFix(next, qi); else screenConfirm();
        });
      });
    }

    /* ── 4. 占う ── */
    function go() {
      var btn = $('askGo') || $('askStill') || $('askOne');
      if (btn) btn.disabled = true;
      if (Snd) Snd.play('tap');
      var input = { question: state.text, reading: state.reading, monthFrom: state.from };
      if (state.single) input.single = true;
      if (state.typeOnly) input.typeOnly = true;
      var noSave = !!state.noSave, HH = noSave ? A.readOnlyHistory() : H;
      var ctx = A.ctxOf(null, noSave);
      ctx.tz = tz();
      Promise.resolve().then(function () {
        /* 同じ日に同じ問い(同じ並べ方)なら、最初に引いた札をそのまま読む(core/keep.js)。保存しないときは、読むだけで書き残さない */
        if (Keep) return Keep.run(HH, { method: id, mode: 'ask', input: input, period: null, now: Date.now(), tz: ctx.tz }, function (inp) { return eng.run('ask', inp, ctx); });
        return eng.run('ask', input, ctx);
      }).then(function (result) {
        var item = A.addResult({ kind: id, input: { mode: 'ask' }, result: result }, noSave);
        A.go('#/r/' + item.id);
      }, function (e) {
        if (btn) btn.disabled = false;
        var el = $('fErr');
        if (el) el.textContent = t('ui.errRun') + ' ' + (e && e.message ? e.message : '');
        if (Snd) Snd.play('nope');
        if (window.console && !(e && e.user)) console.error(e);
      });
    }

    screenInput();
  };
})();
