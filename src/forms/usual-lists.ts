/**
 * The lists of usual words that readers had before today's (usual.ts), where a list was changed after a version was
 * published. The list decides which word a spelling follows, and so whose level it shows: with the first Arabic list
 * (23 Dec 2026), 219 spellings went over to another word, and one the reader had marked without opening its definition
 * would have been shown as Unknown after the update. So the words a reader has marked stay with the word they followed
 * before (app/keep-shown-levels.ts), and for that the earlier list has to be known.
 *
 * WHEN YOU CHANGE A LIST, add a function here at the end of its language's row, and the new fingerprint to
 * tests/usual-lists.test.ts, which fails until then. The function gives the list as it was, from today's: undo your
 * change on a copy. Changes made between two published versions can share one function. A change of the language's
 * word pairs (word-pairs.ts) counts as one of its list.
 */
import type { FormTable } from './table';

type Usual = ReadonlyMap<string, string>;

/** The Russian spellings the list named no word for, or another one, before 24 Dec 2026 (строгая "strict" was строгать "to plane"). */
const RUSSIAN_SINCE_24_DEC = [
  'бухая', 'вещая', 'витая', 'заезжая', 'какая', 'личной', 'некая', 'нищая', 'округ', 'округе', 'округу', 'порой',
  'приезжая', 'проезжая', 'скупая', 'строгая', 'хворая', 'хромая',
];

/** The Swedish spellings the list named no word for before 24 Dec 2026 (skydd "protection" was a form of sky, son "son" of so "sow"). */
const SWEDISH_SINCE_24_DEC = `
  andas anförande antagande avlägsna avslöjande avundsjuka bakomliggande banan beaktande bemötande berättigande
  beslutsfattande betydande betänkande blivande bot botten bredd brons brottas bubbla byggande böter dags dans data
  dator designer dominans dricks eko erbjudande erfaren erkännande farao fasad fett flytt format framförande
  framstående frihetsberövande fästa följd fördömande föreläggande företagande förfogande förhärligande förhör
  förordnande förs förtydligande förverkande genomförande genomgående gifta gifter glädjas godkännande golf granne
  grevinna grov grunda grävande gudinna gången gås het heta historiker införande ingripande kapten kassa katt klara
  klargörande kläder knep koks konstaterande kors krama kunnande körs leende lopp lyckas lyfta lägg maskerad
  matte meddelande medelålders medgivande misslyckande misstroende mogna mognad mos motsatt mottagande mätta månen
  mått nedslående nämnd närmande ofredande omgifte omhändertagande omnämnande ordnar orättvisa parad parkering
  pastor peppar planet politiker prinsessa påstående race radar rang raps redo rike ruttna rättfärdiga rättvisa
  rådande rådde rån råna rök sax skeende skiljas skott skrapa skumma skydd skydda skära skärps sköterska slakt slips
  snor son spana spetälska stackars strida strävan studerande stöds stötta svans svartsjuka svält synas syns sätts
  sår sås sökande tekniker tillkännagivande trä trädde träna tvungen tyckas täcka täcke tänk tänkande tävlande
  underhåll uppförande upphävande uppmärksamma upprätta upprättande upprätthållande uppträdande uteslutande
  utförande utmärkt utnyttjande utseende uttalande uttrycks vakna vana verkningar verkningarna vrede väljare
  välkomnande väninna värma växlar vållande yrkande yttrande ägande åtagande återinförande återseende överdriven
  övervägande
`.trim().split(/\s+/);

/** The Italian spellings the list named no word for before 24 Dec 2026 (sole "sun" was a form of solo "alone", prodotto "product" of produrre). */
const ITALIAN_SINCE_24_DEC = `
  accetto accusa agente aggiunta alba allarmante allegato alternativa amante amare assistente attesa attestato
  attore attrice avanzata bandito basato battuta bimbo botte brama brevemente brillante bucato caduta calma cantante
  capita caratteristica cattura cavolo censura chimica classica clinica collega comandante compagna compagne
  comparsa competente componente compromesso comunicato concordato condanna condotta conferma conquista consegna
  conseguente conserva consolato conta conte contenuto contesa convincente coperta coperte copia corrente corretto
  corsa corse corto crescente critica cuba cucina dai danno data date dati dea dee delitto denominato denuncia
  desidero destra detenuto dettato dia dinamica dipendente dipinto direttiva dirigente disciplina disfatta diverse
  divisa dominante dritto edilizia elettronica emigrato ero espresso etica fabbricato fame fatti ferita ferite
  ferito fertilizzante fidanzata fidanzato figlia fila filmato firma fisica folle formula galla gatto giunta giurato
  imboscata impegnato impiegato imposta imputato incredibilmente indagato indulto informatica informativa insegnante
  intesa intitolato intuito legato letto leva logica manca mandato manifesta marchese marcia marino matematica
  meccanica merita messa minimo modifica mole morso mosca mossa narrativa nato negoziato neo nomina nonna nonno nota
  nove novella offesa operai ottica padrone partita partite passa peggio perdono perito pesca pianto poetica
  polemica politica pontificato portata portiere porto posa posata posate posta poste potente pratica prima
  principessa prodotto promessa pronuncia proposta protesta prova pulizia punta puntata puramente puro quadrato
  raccolta raccomandata ragazza ragazzina ragazzino ragazzo rappresentante recita regia regina regola regolarmente
  replica riassunto richiamo richiesta ricordo ricorso rimpianto rinuncia riso rotta rotte rovina sale san scelta
  scomparsa sconfitta scoperta scossa seguente sete signora signore situato so soldi sole solitamente sopravvissuto
  sorgente sorpresa sorriso sorte sparse spesa spia spinta sposa sposi statistica stia sveglia svizzera svolta
  taglia tematica tenente tesi tessuto testa tinta tipico torre torta tortura traccia tratta trattato tutela udito
  vale valuta vapore vedova velo venti verifica veste vestito viola visita vivente volante zia
`.trim().split(/\s+/);
/** The French spellings the list named no word for before 24 Dec 2026 (fumée "smoke" was a form of fumer, réfugié "refugee" of réfugier). */
const FRENCH_SINCE_24_DEC = `
  abonné allié anse aperçu assistant avancée avions balade bienvenue bis blindé bordée bouchée boxe censure challenge
  chorale coiffeur coiffeuse collégiale composante comprimé compromis coordonnée cornée diesel directrice données
  droite dupe déchet dédicace défilé délégué démenti dérivé déroute détenu employé expatrié explicite fabrique faits
  fatigue fessée fiancé fiancée file fondue foulée frappé frite fumée gelée générique habitué homologue hôte immigré
  insurgé jetée jetées jument juré limousine maîtresse menace module nièce note ottoman ovule parade parent partis
  perse pique planche pompe portée portées poussée poussées produits préjugé prétendant quadruple raccourci rangée
  recommandé renommée repère revenu ronde ruine réfugié résident résumé soupe teint teinte teintes tracé tranchée
  triomphe variante vendeur vernis visa écrits émigré énoncé équipée équipées étendue
`.trim().split(/\s+/);
/** The Portuguese spellings the list named no word for before 24 Dec 2026 (imposto "tax" was a form of impor, ruído "noise" of ruir). */
const PORTUGUESE_SINCE_24_DEC = `
  achado achados aliado aposentado arguido atestado calçada certificado comprimido comunicado comunicados convidado
  ditado empregada empregadas empregado enunciado ferida feridas ferido imposto jurado licenciado mandado mandados
  meado meados namorada namorado penteado pressuposto refugiado reinado resfriado ruído traçado traçados vestido
`.trim().split(/\s+/);
/** The spellings of the Arabic list that the table of forms lacks: they followed themselves until 24 Dec 2026 (حياتها "her life" was not حياة). */
const ARABIC_NOT_IN_TABLE = `
  أسرهم أيديهم الإعاقة التغلب التكاليف القادة المتابعين المتبقية المتجددة المتطلبات المتنامية المستدامة
  المضللة الناشط الناشطة الناشطين بأكمله بأكملها بالأمازيغية بالبنجابية بالفرنسية بتهم بشعبية بصور بطرق بطريقة
  بعدة بعضنا بقانون بلغة بلغتهم تعنيه تمكنهم حياتك حياتنا حياته حياتها حياتهم خططه خلالها قادة قصصهم قوتها
  لأسباب لأشهر لبضعة لتصبح لجزر لغزة لفهم لقوات لكيفية للأسر للأمم للتغلب للدول للسكان للعامة للغات للغة
  للقراء للقصص للكتب للنساء لمثل لنساء ليصبح نشرته وأشعر واجتماعية والأخلاقية والأرز والإقليمية والاجتماعية
  والتعرف والتقنية والخاصة والدتك والدته والدتها والدتهم والدول والسكان والشرق والفرص والقصص والكتب والمالية
  والنساء وتحد وتصبح وتقول وصور وطنهم وفرص وقصص وكيفية ومؤخرا ومرافق
`.trim().split(/\s+/);
/** The Arabic spellings the list named no word for before its second round on 24 Dec 2026 (سكانها "its inhabitants" was a form of سكان "rudder"). */
const ARABIC_SINCE_24_DEC = `
  أجراه أجراها أدلت أمانا السنين بدت تأسست تتشكل تشكلت جرت سكانه سكانها سكانهم فرضته فرضتها فعلته فعله فعلينا
  فعليهم قمنا قوتنا قوته قوتهم لحل للبرازيل للعب ليعيلها معالم معالمها نراه نشرتها نمت واجهته واجهتها والديني وجهه
  وجهها وصفته وصفتها وصفه وصولها وضعتها يراه يعارضون
`.trim().split(/\s+/);
/** The Danish spellings the list named no word for before 24 Dec 2026 (mange "many" was a form of mangen, læge "doctor" of læg "calf"). */
const DANISH_SINCE_24_DEC = `
  afsted angreb arbejderne arbejdernes besat bind brød bundet båden danse danses deles design duet dårlig død ens fat
  fedt flæng fordeles fremmede fx færdes g galt gifte hals handler havne henseende hobes holdes hule indgreb interview
  klap klare km kontrollere kontrolleres kors koste kvarter kære lede lege lette levere luder lufte lykkes læge længes
  lærerne lærernes løse mange mindes minus mødtes mørke narre net norden nød omgås optræden passer pisk piskes plus
  pres producere pust ramme rette ringe ros ruderne råde råder samlever sang sejre selvom senest sigtet skilt skred
  skriv skændes skære skønt slås snak snit starter stave stop suk svare såre tast timers træner tusinder tvang tyve
  udstyret undskyld vend vinde voksen øv
`.trim().split(/\s+/);

/** The Danish spellings that went over to another word in the version after 2.5.0 (foruden "besides" was a form of forud "ahead"). */
const DANISH_SINCE_26_DEC = `
  administrerende afvigende aner anmelderne ansøgere ansøgerne aske bage bages bageste beboere beboerne besidder
  beskytter bringes citere citeres deltagere deltagerne draget drevet egner ejer eventuelt fanget fjernet foruden
  gældende hyldes indvandrerne kendte knasterne kommende kostet krige levende lignende manglende menes ment
  omfattende omgående orker passende præstere puslet ramt relativt rykker sikre skiftet skinner skuffede slette
  slettet smed snavsede sortere spænder stak stammer startet stående taxier tegne tegnet tidligere tilfredsstillende
  tilhører tænker udvalgte vaccineret vejes vides vokset
`.trim().split(/\s+/);
/** The Norwegian spellings the list named no word for before 24 Dec 2026 (jobber "works" was a form of jobb "job", ender "ends" of and "duck"). */
const NORWEGIAN_SINCE_24_DEC = `
  anken bekjente besteforeldre blomstrer bommer bæsjer dekket design ender fangene fanger fans fengslet forbehold
  funker fyrer gifter hakket hamrer jakter jobber kjefter klokker kopper krangler krøllene leier leker leter lista mas
  minste mora ol opphør overfall paragrafer passer pensjoner pustet ringer skadd stolte styr tiltalte turt utspill
  varer vasker virvler vist
`.trim().split(/\s+/);
/** The Dutch spellings the list named no word for before 24 Dec 2026 (kat "cat" was a form of katten "to scold", daarna "after that" of na "after"). */
const DUTCH_SINCE_24_DEC = `
  aanbidder aangezien aanhang aankoop aanmaak aanpak aanvraag aarden abt achteren achterhoekse achterneef acteur
  actrice adriatische afdoende afghaanse afghanen afrikaanse afrikanen afval afzet afzetten agente albanese albanezen
  algerijnse ambassadrice amerikaanse amerikanen amsterdammers amsterdamse anders angelsaksische antilliaanse
  antwerpenaren arabieren arabische aramese aren argentijnen argentijnse arische armeense armenen armeniërs
  atlantische australische australiërs aziaten aziatische azteken baanwielrenner baat babylonische bak bakken balinese
  baltische barman baron barones barvrouw baskische bataven bazin bediende beeldhouwer beer beheren beierse bekken
  belg belgen belgische bellen bengaalse beperkte beraden berbers beseffen bestellen beval bewindsman bezit bezoeken
  bezorgde bibliothecaris bijbelse bijten binnenste bioloog birmese boer boerin boezemvriend boliviaanse boog boot
  bosnische bot bovenste boycot brabanders brabantse braziliaanse brazilianen bretonse britse britten bronzen
  brusselaars brusselse buitenste bulgaarse bulgaren burggraaf buurvrouw byzantijnse californische cambodjaanse
  canadese canadezen caraïbische caribische catalaanse catalanen cellist celliste chat chef chileense chinees chinese
  chinezen claim congolese cubaanse cubanen daaraan daarachter daaraf daarbij daarbinnen daarboven daarbuiten daardoor
  daarin daarlangs daarmede daarmee daarna daarnaar daarnaast daaromtrent daaronder daarover daarrond daartegen
  daartegenover daartussen daaruit daarvan daarvandaan daarvoorbij dalen dans danser danseres dar data debutant
  deelneemster deense dekken delftse denen dichteres dieet dom draaien drentse drugs duiken duitse duitsers
  duitstalige duwen echtgenote egeïsche egyptenaren egyptische eigenares einde engelse engelstalige enzovoorts eraan
  erachter eraf erbij erbinnen erboven erbuiten erfgenaam erfgename erin eritrese erkende erlangs ermede ermee erna
  ernaar ernaast erom eromtrent eronder erover errond ertegen ertegenover ertoe ertussen eruit ervan ervandaan ervoor
  ervoorbij europarlementariërs europeanen europese feministe filipijnse filistijnen finaliste finnen finse flop
  fokken frankische franse fransen franstalige friese fysiotherapeut galaten galliërs gastvrouw gedicht gelden
  gelderse geliefd gentenaars georgische gerecht gereed gerst gewond ghanese gist gisteravond gistermiddag
  gistermorgen gisterochtend godin gokken goudse graaf gravin grieken griekse groningers groningse grootmoeder groots
  grootvader guatemalteekse haagse haan haarlemse haat hagenaars halfbroer halfzus haïtiaanse hebreeuwse hebreeën hel
  heldin hertog hertogin hieraan hierachter hieraf hierbij hierbinnen hierboven hierbuiten hierdoor hierin hierlangs
  hiermede hiermee hierna hiernaar hiernaast hierom hieromtrent hieronder hierover hierrond hiertegen hiertegenover
  hiertoe hiertussen hieruit hiervan hiervandaan hiervoor hiervoorbij hindoestanen hockeyster hoef hogepriester
  hollanders hollandse hongaarse hongaren hout houten huisman huisvrouw ieren ierse inbreng indiase indische indiërs
  indonesische indonesiërs inlichtingen instructeur invoer inzetten ionische iraakse iraanse irakezen iraniërs
  israëlieten israëlische italiaanse italianen japanners japanse javaanse javanen jeugdvriend joegoslavische jonkvrouw
  jurist juriste kaapse kaapverdische kampioene kandidate kapper kapster kas kassier kassière kat kater kazachen
  keizerin kelner kelten keltische keulse kies kiezer kirgizische klassen klassieker klassiekers klinken kloppen
  knecht koe koerdische kokkin koptische koreaanse koreanen kraken kroatische kroonprins kroonprinses kunstenares
  kussen laden laotiaanse lat latijnse leed leeuwin leg leidse lenen lerares letse libische libiërs lift lifter lijmen
  limburgers limburgse litouwse lokken londense loon lui luis lust luxemburgse m macedonische maleisische maltese
  marokkaanse marokkanen masseur masseuse mate medewerkster mee mensenrechtenactivist merken meten mexicaanse
  mexicanen middels minnaar minnares mislukte molukkers molukse mongoolse moslima mout naaste nederlanders nederlandse
  nederlandstalige neef negerin nepalese nicht nieuws nieuwslezer nigeriaanse nijmeegse noorse noren ober oeigoeren
  oeigoerse oekraïense oekraïners oezbeekse omroeper omroepster omzetten ondergrondse onderste onderwijzer
  onderwijzeres onderzoeken onderzoekster ontbijt oogst ooi oostenrijkers oostenrijkse opbouw operazangeres opgelucht
  opstappen opvang opvangen opzetten ouders overgrootmoeder overgrootvader overijsselse overlopen oversteek oversteken
  overvallen overwegen pacifische palestijnse panamese paren parijse patriarch peruaanse perzische peter pianist
  pianiste pik plagen plant pleiten plots poes politica politicus pools poolse poppenspeler portugese portugezen pot
  presentator presentatrice priesteres proeven pruisische psychologe psycholoog psychotherapeut put putten raadsman
  raadsvrouw raden receptionist receptioniste rechters rechts regelen regentes remmen rennen reu rit roemeense
  roemenen roepen roes rok rollen romeinse ronden rook roomse rot rotterdammers rotterdamse rus russische saksische
  sallandse samenhang schaatser schapen schat schijnen schilderes schoonmaakster schoonmaken schoonmaker schreeuwen
  schreven schrijfster schuiven secretaresse secretaris serveerster servische siamese siberische siciliaanse skiër
  slaaf slagen slavin slavische slepen sloveense slowaakse socioloog soedanese somaliërs spaanse spaanstalige
  spanjaarden spartaanse spartanen speelster spot spreekster staart stagiaire stalen stelen steward stewardess
  stichten stichtse stoppen storten streek strijden strikt stromen stuiten surinaamse surinamers syriërs tadzjiekse
  taiwanese tanzaniaanse teef teelt tehuis teken telefonist telefoniste tellen tennisser tennisster terugval test
  testen teveel texaanse texanen tibetaanse tonen tovenaar tovenares tranen trappen trojaanse troost tropen trouwen
  tsjechen tsjechische tsjetsjeense tukkers turken turkmeense turkse tweet twentse typen uitkijken uitroepen uitval
  uitvallen uitvoer utrechters utrechtse vakman vals vat vaticaanse veerse veluwse venetiaanse venezolaanse
  venezolanen verbaasde verboden verbond verdacht verenigd verenigde verkoopster verkoper verlengde vermoeide
  vernietigde veroordeelde verouderde verpleger vers vertaalster vertaler vertoon vervallen verwijt verwijten
  verzorgde victoriaanse vierde vieren vietnamese vietnamezen vikingen violist violiste vlaamse vlamingen vloeien
  vlucht vluchten vocht voetbalster voltooide voorbehoud voornemens voorzitster voren vormen vorst vorstin vos vrezen
  vrijer vrijgesteld vuist vuren waalse waaraan waarachter waaraf waarbij waarbinnen waarboven waarbuiten waardoor
  waarin waarlangs waarmede waarmee waarna waarnaar waarnaast waaromtrent waaronder waarover waarrond waartegen
  waartegenover waartoe waartussen waaruit waarvan waarvandaan waarvoorbij walen wassen weduwnaar weense weerman
  weervrouw weleens wereldkampioene werf werker werkloos werkneemster werkster werper wielrenner wielrenster wijden
  wijken winnares wolvin zaag zakenman zakenvrouw zeemeermin zeeuwen zeeuwse zeiler zetten zeug zeur ziener zijden
  zoenen zondaar zonde zwakte zweedse zwemmer zwemster zwitsers zwitserse zwolse
`.trim().split(/\s+/);

/** The Turkish spellings the list named no word for before 25 Dec 2026 (şarkısı "his song" was a form of şark "east", saldırıyla of salmak "to let go"). */
const TURKISH_SINCE_25_DEC = `
  yarısı yarısında yarısından yarısına yarısının yarısını yarıda görevli hacminde aktarım kademeli yemin hacmi
  yemini kararlı kararlılar saldırıyla doları dolarlık yarasalarla içerikli tanımayı şarkısı şarkıyı şarkıları
  çizildi serisinin parlamenteri geleni bebekleri aşı aşısı aşıyı aşılar partidekilerin yetersiz kapsayıcı
  bağlantılı bağlantı çarptırılabilir çekişmeli rafya yanlıları yakındı gemisi efsanesi annesi toplantısı parçası
  etkisi kopan aşık alması pişirin kaynatın araştırmaya başarıyla yardımıyla üretiminin doğrultusunda dağılımı
  acımasızlığı planlama karşılaşmanın annesiyle özelleştirme örgütlenme yetindi gelişi saran
`.trim().split(/\s+/);

/**
 * The Turkish spellings that went over to another word in the version after 2.5.0 (elimle "with my hand" was "painful",
 * titreye of titremek "title"). Words the list names as themselves and no table has (stok) followed themselves before
 * too, so they are left out here, unless other words are read as forms of them now (artırmak: artırdı).
 */
const TURKISH_SINCE_26_DEC = `
  yanıtla arttır uyandır kurdum listele güncelle postala çalıştır neydi
  ada anlaşılıyor ayna aynalı azaltan açı bakındı derdi dinlerken diyene dünyadaki düşürmüştü elimi elimle fesini
  görüşlerdir görüşleri görüşlerin görüşlerini içimi içinin işidir katındaki manası manasıyla oldular sallana
  titreye toplar uyandıran yarı yağıyla yaşarken yemenili yuvarlanıyorlardı çıkardığı çıkarıyor örneğini üstündeyse
  derindi düşürdü kurmayı okurken sağırdı trendeki çıkardım çıkardı acıtmak akıma akımda akımdan akımı akımın alıma
  alımdan alımı alımın andırmak ayarlatmak açıklatmak ağlatmak bakımın bakınmak basıma basımda basımdan basımı
  basımın basımız başlatmak bekletmek birimde birimden birime birimi bitirmek deneyimde deneyimden deneyime deneyimi
  deneyimin dinlendirmek duyarlılığı duyuma duyumda duyumdan duyumu duyumun dönüşümde dönüşümden dönüşüme dönüşümü
  dönüşümün düşürmek girişimden girişime girişimin girişimiz gösterimde gösterimden gösterime gösterimi gösterimin
  gösterimiz hatırlatmak hesaplatmak hoşuma hoşuna ilgilendirmek içecekler karının kazanıma kazanımda kazanımdan
  kazanımı kazanımın kiralatmak konumda konumdan konumun kovdurmak kovdurtmak kurama kuramda kuramdan kuramı kursu
  kuruluma kurulumda kurulumdan kurulumu kurulumun kızdırmak ortama ortamdan ortamız rahatlatmak satımı satımın
  sayıma sayımda sayımdan sayımı sayımın serinin soruşturmada soruşturmadan soruşturmalar soruşturmalara
  soruşturmaları soruşturmalarında soruşturmalarından soruşturmalarını soruşturmalarının soruşturmanın soruşturması
  soruşturmasına soruşturmasında soruşturmasından soruşturmasını soruşturmasının soruşturmaya soruşturmayı
  söndürtmek sürümde sürümden sürüme sürümü sürümün tanımda tanımdan tanımın tanıtmak uyandırmak verimde verimden
  verime verimi verimin yapıma yapımda yapımdan yapımın yazıma yazımdan yazımı çalıştırmak çıkarım çıkarıma
  çıkarımda çıkarımdan çıkarımı çıkarımın ölçümde ölçümden ölçüme ölçümü ölçümün ölçümüz
  batımı batımına batımında batımından batımını
  iste yıka yıkıyor yıkıyorum koyun arı sus
  pasta fayda ajanda belde balayı gözde torun filiz mevzuat abide valide hatırat ağda arşın payda gidiş arama büyüme
  dokun yaptırım derdimle kesinleşmek konumlandırmak
  acımasızlık adeta alacaklı analist analizci aracılık arayış araştırmak artist artırmak atletizm atılım avans
  ayrıştırmak azaltmak ağrıtmak bakiye barındırmak basamaklı batım bayilik bağlayıcılık bağışçı benlik beraberinde
  beraberlik bildiri bileşen bilinmeyen birbirlerini borçlanma boğuk bronz bucaksız bulandırmak bunaltmak
  buruşturmak büyükelçilik camia caydırmak cezai cihatçı cinsiyetçilik cıvata dahası danışmanlık dağılım dedektör
  denetlemek depolama derinleşmek destekçi direktörlük disk dondurmak doğumlu durgunluk dışındaki emeklilik
  erozyon etrafındaki euro evdeki fon forvet frank frenlemek gazetecilik gençleştirmek gerginleştirmek getiri
  golcü golf gönüllülük görevlendirmek gösterge göçürmek güvence güçlendirmek halef halen heyecanla hükümsüz
  ihracatçı ilişkili incecik incitmek itibari iyimserlik işletmeci kadro kamp kandırmak kanyon katılımcı
  kesinleştirmek kolaylaştırmak konaklama konsept konumlandırılmak kopuk kozmetik krater kırıklık laiklik lojistik
  madencilik mikro minnettarlık momentum monte motivasyon muhatap müslüman naiplik nezdinde onarım organizatör
  panjur paraşütçü parkur parlamenter partikül patent piskoposluk pişirmek podyum politikleştirmek protokol pub
  pırıl radikal rahatlıkla reyting romancı romantizm romatizma sakıncalı sansasyonel saptırmak satım savcılık
  savunmasız seksapel semptom serinletmek siber silahsızlandırmak silahsızlanma silik skorbord solgun soruşturmak
  sosyalleşmek spa sponsor sponsorluk stok süresince sıkıştırmak sınıflandırmak sıvılaştırmak taraftarlık
  taşımacılık tedavül tekli temerrüt teslimat ticarethane toparlamak toparlanmak toslamak tutarlı türbin ulaştırma
  ustaca usulca uygulayıcı uğurlamak vergilendirmek veto vuruş web yaklaşım yanıltmak yanındaki yatıştırmak
  yayıncı yaşayış yetiştirici yoksunluk yoktu yuhalamak yuhalanmak yumuşamak yumuşatmak yıldönümü yıldırmak yırtık
  zorlaştırmak çamaşırhane çarptırılmak çatık çeviklik çevrelemek çoğaltmak çöküş önerge özenle ürkütmek ürpertmek
  üstlenmek ıskarta şimdiden şnorkel
  burundi tuvalu palau ruanda demeter yahudi kamerun kanada tatar varna helen atatürk almanca titania astana manasdır
  selma tonya portia almanya çekçe romanya durango latince pekin alman kahire nasılsınız nasılsın barça bartu haldun
  kazakça sefiller kırklareli kızıldeniz siktir asur göktürk okyanusya sicilya karadeniz alpler keşke karaman
  kırklarelili yemenli tayca almancı akıner aksun akıntan aktuğ yakup tatarca birce göksu gülsu yıldıray hamza altan
  hüsnü altınçiçek bayar altınnur altınay yelda şeyma tansu doğaner altınhan ataan tanaydın tamaydın erksun baştuğ
  yamansoy yenerol yılmazok toydeniz hamdi dolun birtan lubunyaca bursa yamaner yamanöz yamantürk yamanyiğit altaner
  emine gence tuğçe mekke burçin bennu edirne kayseri helike perdita mesudiye neredeyiz etiler hande kansu ulusalcılık
  sarıdeniz dalmaçya öveçler galata bakmaksızın alanya bandırma makbule karaimce esnasında yenice mutki düzce susurluk
  sakarya samiye manisa alupka edirneli alanyalı bursalı bartın burdur mardin esenler bakırköy çekmeköy çatalca
  ümraniye gürsu demre döşemealtı kumluca başkale muradiye altındağ altınözü iskenderun aziziye yakutiye oltu tortum
  incesu vasıtasıyla salıpazarı atakum ihsaniye altıeylül havran yenipazar karacasu germencik doğanşehir doğanyol
  altınekin doğanhisar ikizce çağlayancerit göksun darıca kandıra karasu serdivan sapanca kaynarca arifiye fethiye
  ortaca besni kâhta altıntaş içtimalcılık germenik şermin neticesinde efenim altınyayla doğanşar pireneler kevser
  çeçen flaman ardanuç iskenderiye yıldızeli doğanyurt kızılırmak kemaliye refahiye sarıkamış tuzluca eğirdir
  gelendost yenişarbademli karamanlı altınova güneysu kalkandere bulancak doğankent çukurca hizan nazımiye alacakaya
  kovancılar sivrice yedisu altunhisar incila çekya fakriye saadettin ulviye neyleyim sirkiye safiye tataristan
  korutürk gençtürk salur nurten nesrin hakaniye gümüşsuyu sekendiz cengiz kırgız berrin değirmencik sebebiyle
  altınordu aracılığıyla yiddiş doğankaya doğandere zekeriya fahriye şeyda saksonya hamide nartan altınyazı altınkaya
  karamanoğulları karamanoğlu barla çeltikyolu genelinde bağsaray değirmendere bildirge antlaşma içişleri tamsayı
  eczacılık florida atlantik atlanta kevin içerde içersinde altar allan görüntülemek uyarlamak kapsamak ankara
  istanbul adana konya izmir amerika avrupa türkiye ermeni ermenistan italya ispanya rusya fransa ingiltere belçika
  california pensilvanya içerden içerdeki kapsar antlaşması antlaşmasının antlaşmasına antlaşmasını antlaşmasında
  antlaşmalar antlaşmaları kaplandı yoldu ayırdı amerikan italyan
  amerikanın helena selman
  almanlar desenli eksenli baltık soğurum siliya sinerji
  abideleştirmek aksatmak aksırtmak belirsizleştirmek bereketlendirmek birazdan birleştirdiler camlatmak
  dakikalarca dalgalanma domaltmak döşetmek düzenleyici eşleştirmek filizlendirmek gebertmek geliştirmeci
  hançerletmek inceltmek kaplatmak kaplattırmak katlatmak kovuşturma koşturdular likidite ovalatmak pazarlamacı
  rutubetlendirmek sağduyulu sevindirmek silahlandırmak sinirlendirmek soğudular taşlatmak topraklatmak utandırmak
  yedirtmek yoklatmak yoksullaştırmak zımbalatmak çabukça çaresizce ördüler
`.trim().split(/\s+/);

/** The Russian spellings the list named no word for before 26 Dec 2026 (мистика "mysticism" was a form of мистик "mystic"). */
const RUSSIAN_SINCE_26_DEC = `
  авторский ара грешный изобара кадр кладовая классик кондитерский лавр месячный мистика мостовая опала покои пятка
  рассесться родные сантехника сметь сук суша трибуна фига целое чайный чинара шорты
`.trim().split(/\s+/);

/** The Ukrainian spellings the list named no word for before 26 Dec 2026 (вія "eyelash" was a form of вій, a spirit). */
const UKRAINIAN_SINCE_26_DEC = ['білок', 'вія', 'капелюх', 'плата', 'рана', 'середнє', 'сорок', 'трибуна', 'рис', 'плачу'];

/** The Polish spellings the list named no word for before 26 Dec 2026 (poszła "she went" was "get out", woli of wola "ox"). */
const POLISH_SINCE_26_DEC = `
  padłem sprzedaj da dali dno dudy dziedzina dzieją dzwony jada jadać jaka kogo krzakach krzywi kur kura kury laska lepiej lewa lewy
  leżeli lina marka marszałka masz matura miała młodszych nożny ogródek pana pani panie panią pewna pewny poczuć podane
  podejść podobają podobać pomocy poszedł poszli poszła poszło powierzchnia powstać praktyka przestrzeń przyjaciółka
  przyznawać płynąć rany robota robotnicy robotników rosnąć rosły ruda rudy skazać starczy starczyć starsza
  starszego starszej starszy starszych starszym statystyka stawać strzał suszy suszyć technika trup trupa wola woli
  wolne wrotka wynieść wyniosły zajść zaskoczyć zemrzeć
  zajęty
`.trim().split(/\s+/);

/**
 * The words in -nie and -cie that the Polish list had before 26 Dec 2026. The others there are nouns made from a verb
 * that have a meaning of their own (pomieszczenie "room" was a form of pomieścić "to accommodate").
 */
const POLISH_IN_NIE_BEFORE_26_DEC = `
  bezpiecznie brzmienie błyskawicznie cierpienie danie delikatnie dochodzenie dziwnie generalnie gwałtownie
  głosowanie głównie istotnie jedynie konkretnie leczenie miesięcznie mieszkanie milczenie następnie nielegalnie
  niepotrzebnie niespodziewanie nieuchronnie normalnie odniesienie oficjalnie ostrożnie poczucie podejście podobnie
  pojęcie politycznie porozumienie posiedzenie postępowanie poważnie powszechnie pozwolenie pozytywnie położenie
  przeciwnie przejście przekonanie publicznie rozwiązanie różnie samotnie skutecznie specjalnie spodnie spojrzenie
  spotkanie sprawnie strasznie systematycznie sztucznie tradycyjnie uczucie widocznie wiecznie wspólnie wystąpienie
  zachowanie zakończenie zamówienie zaproszenie zastosowanie zaufanie świetnie
`.trim().split(/\s+/);

/** Today's list without the spellings added since. */
const before = (added: readonly string[]) => (today: Usual): Usual => new Map([...today].filter(([spelling]) => !added.includes(spelling)));

/**
 * The Arabic spellings the list named no word for before its round on 26 Dec 2026: verbs said of "I", "we" and "she" that
 * are written like another verb (أسمع "I hear" was a form of أسمع "to make hear").
 */
const ARABIC_SINCE_26_DEC = `
  اكل اخذ انت الكتروني الكترونية
  آخذ آكل أبقى أبكي أتبع أترك أجد أجلس أجهل أحفظ أحكي أحمل أخاف أخسر أدور أذكر أذهب أرد أرفض أركض أرمي أروح أزور
  أسكن أسمع أصبر أصدق أصرخ أصنع أضحك أضرب أضع أطلب أعض أعطنا أعطني أعلم أعمل أغضب أغير أفتح أفرح أفشل أفعل أفقد
  أفهم أقابل أقتل أقدر أقرأ أقف أقول أكتب أكذب أكره أكون ألبس ألعب أمشي أملك أموت أنام أنجح أنسى أنظر أهدأ
  ابعد اجمل احب احداث احسن احمد اخبار اخبرني اخر اسرع اسمع اسهل اصغر اطلب اطول اعلى افضل اقرا اقرب اقل اقول اقوى
  اكبر اكثر الاحداث الاخبار الاسنان الان الحلول السيء السيئة الطيور العب العبي المستجدات انها بالقيم تأكل تبكي
  تحضر تحفظ تحكي تخاف تخبرني تخرج تدخل تدخلين ترفع ترمي تزور تسكن تشكر تصدق تصعد تصنع تعزز تفتح تفكر تفهم تقدر
  تقدري تقرأ تكذب تكره تكسر تمشي تموت تنزل تهرب تود حلول خلنا خلني خلينا سيء سيئة شفت شفتك شفته عالي عالية عطني
  علمتني علمنا علمني فضلك فضلكم كانو لحلول مستجدات مضحكة نبدا نبكي نجري نحب نحضر نحكي نخاف ندور نزور نصل نصير
  نضحك نفهم نقدر نقول نكره نكون نمشي نملك نموت نود والقيم وصلتنا وصلتني وصلك وصلني وقيم يبدا يخاف يخبرني يدور
  يزور يعزز يعلم يود يومية
  يدي يديك قلبي عمي كتابي رأسي هاتفي نم قم قل البس مت كسرت فاتني اعطني أجيب يجيب تجيب أجري قف الفطور
`.trim().split(/\s+/);

/** The Arabic list as it was on 25 Dec 2026: تدور was a form of دور "to turn in a circle". */
/** نمت "I slept" was a form of نمى "to grow". */
const arabicBefore26Dec = (today: Usual): Usual => new Map(before(ARABIC_SINCE_26_DEC)(today)).set('تدور', 'دور').set('نمت', 'نمى');

/** The Arabic spellings the list named no word for before 25 Dec 2026 (تشق "makes its way" was a form of أشقى "to make unhappy"). */
const ARABIC_SINCE_25_DEC = ['تشق', 'يشق', 'أشق', 'شقت', 'يداها', 'يداه', 'يداي', 'أدليا', 'أدلت', 'أدلوا', 'سيكون', 'وسيكون', 'ستكون', 'أعرف', 'المباني', 'مبان', 'مباني', 'تفعل',
  'ليكون', 'يمر', 'ويمر', 'تمر', 'يعيد', 'تعيد', 'أعيد', 'يدلي', 'تدلي', 'تحاول', 'تزيد', 'تساعد', 'أعاني', 'ألقي', 'توجد', 'تنشر', 'تقوله', 'يتهم', 'فوزه', 'وزنه', 'وكنت', 'ستصبح', 'سيموت', 'تطلق', 'تسود', 'عينيه', 'ميلا', 'البحار', 'الطويلة', 'الكتل', 'المحلات', 'محلات', 'والمحلات', 'خيارات', 'تحولات', 'سنا', 'تلق', 'وصوب', 'يحضر', 'يخفونها'];
const arabicBefore25Dec = (today: Usual): Usual => before(ARABIC_SINCE_25_DEC)(arabicBefore26Dec(today));
/** تغطي "she covers" was a form of تغطى "to cover oneself". */
const arabicBefore24Dec = (today: Usual): Usual => new Map(before(ARABIC_SINCE_24_DEC)(arabicBefore25Dec(today))).set('تغطي', 'تغطى');

/** The Finnish spellings the list named no word for before 25 Dec 2026 (keräsi "collected" was "your ball", kirjoja "books" an embroiderer). */
const FINNISH_SINCE_25_DEC = `
  voitko lähettikö aikoja aita ajoin arvella arvellaan astuin asua aukeaa epäilemättä eroamme erosi erota erotin hakemista harjasi
  havainnollista henkiin herätä hissien hissillä hissistä hissiä huomaamatta huvikseen huvista huvit hyödyt häpeämme
  hävetä ilmeistä itäisin jatkuva joogaa juoma juoman jäin jäämä jäämän kadota kampasi kannat kannatin katoa katosi
  keksisi keksiä kenkien keräsi kestävä kieliä kihisi kiinnitin kiireistä kirjoitin kirjoja koetin kohtasi kokosi
  koota korvilleen korvilta korvissa koskea kruunaa kruunasi kulu kuluksi kulut kutsua kuuluisin kyseisiin käynnissä
  käytökseen laukkasi lehtiä lisääntyvässä lokiin lukema lukeman luonnokseen luotettava mahdollistamme mahtava
  maineen matkasi mausta mieheen murhasi murrokseen myöhempään neljättä neuloin nimesi norjassa nuoli näkymä näyn
  näytin odotettavissa ohjasi opastin oppi oppien osaamme osasi pala palaisi palasi palkkasi palvelukseen peitin
  pelottava pelottavaa pelottavan pelottavat pelottavia perimä perimän pesivät pesiä pidin pieneni pistin poljin
  puin pystyin pystymme pystyt pääty raukeaa riidellä riidellään riittävät saloihin sanoma satama seinä seinään
  seisoin seisomaan seisoo seistä seistään sekosi soveltuvat sulat suljin suosi surmasi suuntasi syntymä syntymän
  syntymästä syrjään sähköistä tanssia tarkistin tasoista tasoja tausta tiedostamme tilasi toimia toimineen
  toimintoihinsa toimintojen toimitamme toimittavat toimivalta toimivaltaan tuki tulet tulipa tunnista tunteina
  tuumasi tuumia tuumin uhkasi uskoa uskoin uskomme vaadin vaaleissa vaali valitsin varoja vedin vihasi viidettä
  viittasi virtasi voima voimalla voiman voin voinen voit väärinkäytöstä äänestämme
  kettu muna painava synnyin sataa
`.trim().split(/\s+/);

/** The Spanish spellings the list named no word for before 26 Dec 2026 (limpio "clean" was "to clean", embargo "to impound"). */
const SPANISH_SINCE_26_DEC = `
  limpio limpios limpias completo completos completas lleno llena llenos llenas privados privadas ocupados ocupadas caliente calientes estructura cita embargo embargos supuesta supuestas empleados
`.trim().split(/\s+/);
/** The Spanish adjectives that were forms of their verb before 26 Dec 2026 (privada "private" was "to deprive"). */
const SPANISH_UNDER_VERBS: readonly (readonly [spelling: string, verb: string])[] = [['privado', 'privar'], ['privada', 'privar'], ['ocupado', 'ocupar'], ['ocupada', 'ocupar'], ['supuesto', 'suponer'], ['empleado', 'emplear'], ['empleada', 'emplear'], ['empleadas', 'emplear']];
const spanishBefore26Dec = (today: Usual): Usual => new Map([...before(SPANISH_SINCE_26_DEC)(today), ...SPANISH_UNDER_VERBS]);

/** What some Turkish spellings followed in version 2.5.0: adamda "on the man" was a form of ada "island", ördüler "they knitted" of örtmek "to cover". */
const TURKISH_IN_2_5: readonly (readonly [spelling: string, word: string])[] = [
  ['adamda', 'ada'], ['birleştirdiler', 'birleştirtmek'], ['koşturdular', 'koşturtmak'], ['latince', 'latince'], ['soğudular', 'soğutmak'], ['ördüler', 'örtmek'],
  ['bayıldılar', 'bayıltmak'], ['belirdiler', 'belirtmek'], ['bitirdiler', 'bitirtmek'], ['dayadılar', 'dayatmak'], ['ettirdiler', 'ettirtmek'],
  ['fırladılar', 'fırlatmak'], ['güdüler', 'gütmek'], ['ilerlediler', 'ilerletmek'], ['listelemiş', 'liste'], ['patladılar', 'patlatmak'],
  ['programladılar', 'programlatmak'], ['yaradılar', 'yaratmak'], ['yöneldiler', 'yöneltmek'], ['şaşırdılar', 'şaşırtmak'],
];

const words = (text: string): readonly string[] => text.split(' ');
/** Spellings the lists named no word for before the version after 2.5.0 (contas "accounts" was "to tell", modern "mother", dit "says" "a saying"). */
const PORTUGUESE_SINCE_2_5 = words(
  'abro achas amas amo basto bata causo cobro conta contas digamos dê dêem escolho estai falo levante mando nado nego oiça olhas perca recuso saí suba tento toco tomo trago valha vario verão cozinha doem preto pera pesado pesada pesados pesadas molhado molhada molhados molhadas ocupado ocupada ocupados ocupadas limpo limpa limpos limpas chateado chateada chateados chateadas casado casada casados casadas preocupado preocupada preocupados preocupadas aborrecido aborrecida aborrecidos aborrecidas divertido divertida divertidos divertidas zangado zangada zangados zangadas assustado assustada assustados assustadas deitado deitada deitados deitadas cansado cansada cansados cansadas sujo suja sujos sujas salgado salgada salgados salgadas fechado fechada fechados fechadas sentado sentada sentados sentadas quebras falas eivas dobras recolhas botas jantas joeiras matas descartes testas piches pintas implantes rebaixes vazas vestes pares melindres tuítes calumnias desemboques enxágues cometas murchas amarras fisgas flertes focas lanças blasfemas retuítes pregas passas destrinças sacas saias sais quites solas professas checas empolas alçapremas dribles moas arranques alces coletes tiras traves traças transes agrado alçada ameaça anestesia anexo armada atrofia avaria banca bateria bebida bica breca briga burla cantaria captura casarão cautela censura ciranda cobiça cobre colecta coleta colo consola consulta correria costura cura desfeita desova despedida embate encomenda escalada escova escrita escuta factura falha fatia firma folia ganho goleada grelha guinada ida investida jazida jogada lancha livraria malha manobra maquinaria marcha melhora mentira mira mistura papado parada partilha patrulha penhora placa portaria porão pousada prenda queima raia recusa reentrada ressalva retomada roda rodada salvaguarda sola tacada testemunha tortura vinda abará afronta alavanca albarda albergaria alcateia aldraba alforria algaravia algema almoeda alquila alçaprema amarra ambula ameia angaria anilha apostema arara arará arca arcabuzaria armaria atora autopsia azulejaria baba baixaria balança barbearia barganha barrica batera beijoca berça bestaria bicota bimba birita boia borbulha borra bota botina brocha broxa buzina cabriola cagüeta calandra capota carcará carica caruja castanhola ceifa ceva chaga chancelaria charrua chavearia chibaria chibata chicana chicha chila chispa chusma cisma cola collecta conjetura contradança copiara coça debulha delonga demora desmama differença dobra draga drogaria eiva elegia empurra encantaria encosta encrenca entranha entrelinha escadeira escama escaramuça escarcha escolta escora espira espora esporra esquiva estafa estampa estamparia estola estria exegeta expresso fagulha falcoaria falla fanfa farpa fatura faúlha ferraria fisga flete foca fofoca fona forja fractura gadanha ganza ginga gritaria grosa grulha guinda guisa guna hachura hipoteca hospedaria invectiva janota janta jiboia joeira judiaria labuta lamela lanceta lasca leitaria lixa lucta lufa maceta maltaria mama mancha mandinga manilha mascarão mealha melga mescla metralha mexerica milha mirra mobília montaria moranga morrinha míngua necropsia nhanha ordenha outorga paquera paramentaria parouvela patrola pechincha peneira perfumaria permuta picota pila pinta pinça pipeta pirraça plaina planta poda polia porfia prebenda prensa quilha quitanda rasura rebarba rebimba recaptura recompensa reconquista recruta refinaria refrega rega remela rendilha reprimenda retranca rima rola roça rubrica ruga ruge sachola saliva salmoura sarará sela serralharia sobretaxa soca sofisma solda sonda sutura tacha tagarela tarrafa tarraxa tasca tauxia tecla testa tijolaria tocaia tosse tranca transbordo transe trança trava travessa traíra trinca tripa tromba troncha troça turbina urina urtiga vergasta vidraria vindima viola vozearia xereta zica zombaria',
);
const SWEDISH_SINCE_2_5 = ['slaget', 'utslaget', 'modern', 'snarare', 'sköts', 'vart'];
/** करो "do" was a form of कर "tax". */
const HINDI_SINCE_2_5 = ['करो', 'खोजें', 'खोजो', 'बदलो', 'जोड़ो', 'भूलें', 'जांचें', 'अपनाओ', 'बनो', 'समझो', 'त्यागो', 'फोड़ो', 'फूँको', 'स्वीकारो', 'चलो', 'खेलो', 'चाहो', 'सोओ', 'लड़ो', 'तलो', 'ढूंढो', 'बाँधो', 'रगड़ो', 'फेंको', 'घूरो', 'पालो', 'पहचानो', 'भेजो', 'तोड़ो', 'घूमो', 'घेरो', 'मारो', 'जलो', 'छापो', 'सुधारो', 'सोचो', 'रूठो', 'निचोड़ो', 'झाड़ो', 'लगो', 'छूटो', 'खोलो', 'भागो', 'हराओ', 'झूमो', 'टहलो', 'निकलो', 'पुकारो', 'तौलो', 'भरो', 'दौड़ो', 'माँजो', 'नहलाओ', 'सौंपो', 'पहुँचाओ', 'जपो', 'जोतो', 'हारो', 'हँसो', 'जाँचो', 'भूलो', 'कोसो', 'पूछो', 'काटो', 'उतारो', 'छेड़ो', 'हंसो', 'नाचो', 'ख़रीदो', 'खींचो', 'ललकारो', 'जीतो', 'जाओ', 'देओ', 'जगो', 'मांगो', 'चीरो', 'रोको', 'डाँटो', 'परखो', 'पकड़ो', 'नापो', 'चाटो', 'मिलो', 'मानो', 'लूटो', 'माँगो', 'छेदो', 'ढालो', 'मापो', 'सीखो', 'घटाओ', 'पहुँचो', 'बोलो', 'बसो', 'डालो', 'घुसो', 'थूको', 'मोड़ो', 'जानो', 'डरो', 'मनाओ', 'छुपाओ', 'जमाओ', 'बतियाओ', 'उलझाओ'];
const DANISH_SINCE_2_5 = ['synet', 'synets', 'døden', 'fjernes', 'fremtrædende', 'gennemgående', 'klaret', 'nævnt', 'styret', 'støttet', 'vilde', 'sulten', 'normalt'];
const GERMAN_SINCE_2_5 = ['gestellt', 'linke', 'm', 'pläne', 'geboren'];
const FRENCH_SINCE_2_5 = words(
  'dit m vit mets fatiguée fatigués fatiguées rencontre marque représentant dirigeant composant opposant épargne offense récolte réplique assises balance clone combattant commerçant console divorce escalade foire forge gêne insulte loge manœuvre moule mousse muscle nage panique purge résistant sauvegarde sonde souffle surcharge tique torpille valse étudiant ancre balise barde bombarde cale catapulte cire colle copule cravache crible débauche décharge dépouille euthanasie fantasme filtre galère griffe guillotine harpe mendiant négociant oxyde pagaie abats accroche affixe agrafe alkyle amarre amure ankylose apocope apostille apostrophe archive arpège assonance attelle attrape auge badge baffe baliverne ballotte balustre barricade bascule bauge biguine blâme bosse botte bouboule bricole bride bronche brosse bruine bêche cabosse cabriole caillasse caille capote caracole carde caresse chicane chope chronomètre coda combine commandite compresse condoléance confit conjecture couvert crevasse culbute cyanose daguerréotype dope drache décombre découpe dégaine dépense déprise dépêche désescalade détaxe embrouille embûche empenne entaille entourloupe entrave esquisse esquive estampille feinte fesse ficelle fissure fouille fouine galoche gambade gargouille gaze gerbe germe glose godille gomme gouge goupille granule grimace guigne hutte hydrate hâle infirme invalide invective jauge jute lange leurre libelle luge lézarde meuble mime mite mitraille murmure méprise métamorphose natte palabre paluche panse papillote parjure pastiche patine peigne pelote pogne pâture pétarade quadrille rafle rallonge rature ravine recharge retouche ribote ride rime riposte râpe récidive réprimande saccade salive sangle skate soude surtitre tacle taloche tartine toise tonsure torsade tortilla treillage tresse trille tringle urine vadrouille vocalise voltige zona ébauche éclipse écume épice épure étuve étoupe étrille vesse',
);
const ITALIAN_SINCE_2_5 = words(
  'affronto americana ami amo cado cerco cito compro do esca feci metropolitana operatori pago passino pongo provino ricordino scrivano temo vendo arrabbiato arrabbiata arrabbiati arrabbiate occupato occupata occupati occupate pulito pulita puliti pulite bagnato bagnata bagnati bagnate sposato sposata sposati sposate preoccupato preoccupata preoccupati preoccupate annoiato annoiata annoiati annoiate spaventato spaventata spaventati spaventate emozionato emozionata emozionati emozionate stanco stanca stanchi stanche affollato affollata affollati affollate salato salata salati salate malato malata malati malate ritirata finta compressa discendente militante tracciato variante cautela combattente delega esponente proroga ribalta tagliando reticolato amalgama angustia aletta baruffa bestemmia biada bilancia bolla bombarda boria broccia buca bugna caletta calunnia calza campano capitana capovolta cappotta carambola catapulta chiacchiera chioccia ciancia cinto ciuccia coccola colla coltra compianto concia controfirma contromina controprova controreplica coppella copula cornamusa cozza crepa cripta croma decade dedica delibera deroga diffida discolpa disdetta disistima dispensa distesa doga draga elemosina erta favella federa fibrilla fiocina flangia fodera forgia fotocopia frappa frusta garrota glossa gradina gramola granaglia gronda grattugia impala infuso insidia interlinea invidia ipoteca lacrima lagna lamina lancia lesina lima livella lusinga manteca mischia mitraglia mobilia mola molla mora nacchera nappa notifica ode orza pagaia palafitta pastura pattuglia pecca pialla piega piroetta pompa procura prolunga purga questua quietanza ramazza rampogna raspa ratifica razzia retta rettifica revoca ricarica riconferma riconquista riconsegna rimonta riprova ristampa roncola saliva sbarra scaglia scaloppa schiera scia scocca scomunica scopa scoreggia scorribanda seghetta semina sementa servo sferza sfoglia sgombero slitta soffritto sonda soprattassa spannocchia spazzola spilla spira spoletta spranga squama stanga stoppa stria striglia stringa supplica supposta sventola tarma tempra tesa tonsura tormenta transenna trivella tromba turba urina veglia viglia virgoletta zampetta zampogna zappa autodenuncia bulletta',
);
const NORWEGIAN_SINCE_2_5 = ['innlegget', 'overfallet', 'spillets', 'vervet', 'døde', 'faste', 'gode', 'kristne', 'landets', 'nære', 'årets'];
const RUSSIAN_SINCE_2_5 = ['повести', 'правь', 'помести', 'дари', 'считай', 'смотри', 'кладу', 'брось', 'начал'];
const DUTCH_SINCE_2_5 = ['opvallend'];
const SPANISH_SINCE_2_5 = words(
  'aplique añada bebo buena cante caí cierro comento considerada corro crees cruza dale detente devuelta empiece empiezo enseño entrego escapo escriba escucho invite invito luche m mala mato miente miro muera pagué poderes pongo prestas presto quedo sales sepa separo sienta toco tomo vendo verme vete vivamos vivan vives viváis enfadada enfadados enfadadas salada salados saladas casada casados casadas preocupada preocupados preocupadas aburrida aburridos aburridas encantada encantadas agotada agotados agotadas asustada asustados asustadas enojada enojados enojadas sentados sentadas dormidos dormidas perdida perdidos perdidas cerrada cerrados cerradas queridos queridas conocida conocidos conocidas parecida parecidos parecidas apartes redobles repliegues repostes repreguntas represas reproches coacciones codicias despegues despejes garantes garapiñas deformes deleites desarmes aerografías afines sujetas supercargas facturas fajas renuncias derroches derrumbes enganches engarces engastes eslabones esmaltes coreas correlaciones enfermas sisas deschongues caireles caldeas desembarques revoques ahítas meriendas mermas mesuras radiografías atentas asesinas asfixias reflexiones refriegas mazas reverencias deslices deslindes vislumbres cautivas cavas peques indignas suturas contiendas contorsiones encajes valses desmoches desmontes recapturas recargas deshonras desilusiones demoras refacciones embalses duelas repuntes reseñas afrentas agarres dispares chinches chirlas arranques arrastres escabeches escandas escarchas redirecciones cuchas cuches encuadres patrullas peas pecas pechas acucias erosiones sollas alambiques alarmas albergues menciones menguas tensas terraplenes tesas descalzas descargas ciernes cierres cinceles levitas fatigas fecundas apostillas censuras tiznes tiñas frotes frunces frías fuelles forjas desgarres desgastes desgloses bullas burlas bordas boyas bregas raspas desfases mofas moles empujes emulsiones arropes arrugas adarves adiciones parchas parodias ilustres implantes tachas tachones tamices mezclas galardones escayolas escodas escoras lijas lindas muñas colectas coludas sobras sobredimensiones desbarres involuciones satines sazones humas rellenas amagues amargas amarras amarres capeas clausuras clicas transvases empalmes empaques empastes espesas espiches espiras esprintes electrices culíes engranes enjambres pliegues podas embragues succiones suelas sugestiones fracciones fracturas frezas fricciones remaches remates batas bateas estofas abarrotes ablaciones enjuagues barajas barnices riñas roces carcomas recrías sopes alhajas almagres restas zozobras zurras despieces despistes despliegues pifies pilotes pinchas socarras solapes añejas bailes trotes trovas trozas trueques tuestes tundas voleas cosechas encomiendas vibras preselecciones presencias biseles bizmas jimas precisas propicias propinas avizoras avizores ayunas tusas ultrajes catas destapes destemples destetes rías apuntes desajustes lacras lacres ensambles ensanches rearmes fletes flotas chalas cribas reajustes quiebras quiebres derrames derrapes finas fintas fiques alcances alertas anclas anestesias anexas anexiones angostas angustias esquilas esquivas estafas estampas estancas estanques glosas goces regentes lascas lastras lastres laudes lechas telegrafías repescas repiques adjuntas porfías implosiones importunas dispersas choques estreses estruches pespuntes perdones perfecciones perjuras trajines tramas trancas transas anillas antedatas descongestiones convulsiones comandas comas combas compactas tientas tiras tiritas siegas siembras manufacturas marchitas pregones escotas escotes excusas maduras inquietas nafras ocultas ofrendas mancillas manifiestas conjuras conmociones conquistas planchas orines orlas ovaciones externas extorsiones confecciones conformes atraques atrofias envases envidias hermanes festines fichas fijas punas gratines trillas trinas obsesiones obvias aceres guaras guayas guindas guisas hilvanes almohazas alumbres pernoctas chapes charlas chichas chiches chifles tapias ',
);

/** buenas "good" was a form of buena "inheritance", crea "creates" of creer "to believe", apuesto "I bet" of aponer "to appose". */
const spanishAt2_5 = (today: Usual): Usual => new Map(before(SPANISH_SINCE_2_5)(today)).set('buenas', 'buena').set('crea', 'creer').set('apuesto', 'aponer');
/** lot "let" was a form of late "to pretend". */
const norwegianAt2_5 = (today: Usual): Usual => new Map(before(NORWEGIAN_SINCE_2_5)(today)).set('lot', 'late');

/** guardo "I look" was a form of sguardo "glance". */
const italianAt2_5 = (today: Usual): Usual => new Map(before(ITALIAN_SINCE_2_5)(today)).set('guardo', 'sguardo');

const polishBefore26Dec = (today: Usual): Usual =>
  new Map([...before(POLISH_SINCE_26_DEC)(today)].filter(([spelling, word]) => word !== spelling || !/[nc]ie$/u.test(spelling) || POLISH_IN_NIE_BEFORE_26_DEC.includes(spelling)))
    .set('powstanie', 'powstać')
    .set('tą', 'tą');

/** The list is the same: it was then that all forms of a word, and the words for a man and a woman, began to follow one rule (word-pairs.ts). */
const asToday = (today: Usual): Usual => today;

const EARLIER_LISTS: Readonly<Record<string, readonly ((today: Usual) => Usual)[]>> = {
  // There was no Arabic list before 23 Dec 2026.
  ar: [
    () => new Map(),
    (today) => arabicBefore24Dec(before(ARABIC_NOT_IN_TABLE)(today)),
    (today) => arabicBefore24Dec(today),
    arabicBefore25Dec,
    arabicBefore26Dec,
    asToday,
  ],
  // чаще "more often" was a form of чаща "thicket".
  ru: [
    (today) => new Map(before([...RUSSIAN_SINCE_24_DEC, ...RUSSIAN_SINCE_26_DEC, ...RUSSIAN_SINCE_2_5])(today)).set('чаще', 'чаща'),
    before([...RUSSIAN_SINCE_26_DEC, ...RUSSIAN_SINCE_2_5]),
    before(RUSSIAN_SINCE_2_5),
    asToday,
  ],
  uk: [before(UKRAINIAN_SINCE_26_DEC), asToday],
  pl: [polishBefore26Dec, asToday],
  sv: [before([...SWEDISH_SINCE_24_DEC, ...SWEDISH_SINCE_2_5]), before(SWEDISH_SINCE_2_5), asToday],
  it: [(today) => before(ITALIAN_SINCE_24_DEC)(italianAt2_5(today)), italianAt2_5, asToday],
  fr: [before([...FRENCH_SINCE_24_DEC, ...FRENCH_SINCE_2_5]), before(FRENCH_SINCE_2_5), asToday],
  // basta "enough" was a form of bastar until 26 Dec 2026.
  pt: [
    (today) => new Map(before([...PORTUGUESE_SINCE_24_DEC, ...PORTUGUESE_SINCE_2_5])(today)).set('basta', 'bastar'),
    (today) => new Map(before(PORTUGUESE_SINCE_2_5)(today)).set('basta', 'bastar'),
    before(PORTUGUESE_SINCE_2_5),
    asToday,
  ],
  // voornamen "first names" was a form of voornemen "intention" until 27 Dec 2026.
  nl: [
    (today) => new Map(before([...DUTCH_SINCE_24_DEC, ...DUTCH_SINCE_2_5])(today)).set('voornamen', 'voornemen'),
    (today) => new Map(before(DUTCH_SINCE_2_5)(today)).set('voornamen', 'voornemen'),
    asToday,
  ],
  da: [
    before([...DANISH_SINCE_24_DEC, ...DANISH_SINCE_26_DEC, ...DANISH_SINCE_2_5]),
    before([...DANISH_SINCE_26_DEC, ...DANISH_SINCE_2_5]),
    before(DANISH_SINCE_2_5),
    asToday,
  ],
  nb: [(today) => before(NORWEGIAN_SINCE_24_DEC)(norwegianAt2_5(today)), norwegianAt2_5, asToday],
  // plumpste "fell with a thud" was a form of plump "dumpy" before 26 Dec 2026.
  de: [before(['plumpste', 'plumpsten', ...GERMAN_SINCE_2_5]), before(GERMAN_SINCE_2_5), asToday],
  es: [(today) => spanishBefore26Dec(spanishAt2_5(today)), spanishAt2_5, asToday],
  fi: [before(FINNISH_SINCE_25_DEC), asToday],
  tr: [
    (today) => new Map([...before([...TURKISH_SINCE_25_DEC, ...TURKISH_SINCE_26_DEC])(today), ...TURKISH_IN_2_5]),
    (today) => new Map([...before(TURKISH_SINCE_26_DEC)(today), ...TURKISH_IN_2_5]),
    asToday,
  ],
  // There was no Hindi list before 25 Dec 2026.
  hi: [() => new Map(), before(HINDI_SINCE_2_5), asToday],
  en: [asToday],
  id: [asToday],
};

/** The number of the language's list today: how many earlier ones there were. */
export const usualListNumber = (language: string): number => EARLIER_LISTS[language]?.length ?? 0;

/** The language's list when it had this number. */
export const usualListAt = (language: string, number: number, today: Usual): Usual => EARLIER_LISTS[language]?.[number]?.(today) ?? today;

/**
 * The number of the list from which on a participle's agreeing forms follow its verb (participle-rows.ts): with the
 * earlier ones, Italian "considerata" followed considerato.
 */
const PARTICIPLES_UNDER_VERBS_SINCE: Readonly<Record<string, number>> = { it: 1, fr: 1, pt: 1, nl: 1 };

/**
 * The table as it answered when the language's list had this number. Until the version after 2.5.0, Turkish altındaydı
 * "was under" followed altın "gold" (turkishWordBeforeLastPart in turkish-nouns.ts), and Finnish annettuja "given" and
 * kalleimpia "the dearest" and Arabic الإثنين "Monday" were words of their own (participles.ts, arabic-hamza.ts).
 */
export const tableReadAsAt = (language: string, number: number, table: FormTable): FormTable =>
  number < (READ_OTHERWISE_SINCE[language] ?? 0) ? { ...table, asIn2_5: true } : table;
/** The number of the list from which on words the table does not list are found otherwise than in version 2.5.0. */
const READ_OTHERWISE_SINCE: Readonly<Record<string, number>> = { tr: 2, fi: 1, ar: 5 };

/** Whether participles followed their verb when the language's list had this number. */
export const participlesUnderVerbsAt = (language: string, number: number): boolean => number >= (PARTICIPLES_UNDER_VERBS_SINCE[language] ?? 0);

/** The number of the list from which on words that share a level follow one of them: "niña" niño, "best" good (word-pairs.ts). */
const WORD_PAIRS_SINCE: Readonly<Record<string, number>> = {
  ar: 6, da: 4, de: 3, en: 1, es: 3, fi: 2, fr: 3, hi: 3, id: 1, it: 3, nb: 3, nl: 3, pl: 2, pt: 4, ru: 4, sv: 3, tr: 3, uk: 2,
};

/** Whether the language's pairs were followed when its list had this number. */
export const wordPairsAt = (language: string, number: number): boolean => number >= (WORD_PAIRS_SINCE[language] ?? 0);
