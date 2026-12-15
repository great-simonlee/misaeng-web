/**
 * 기관 소개 (owner 2026-12-15): link-only 공고(국제기구, src/lib/jobs/linkOnly.ts)의 상세에 붙는 짧은 소개.
 * 공고 내용은 기관 사이트에만 두지만, 기관이 어떤 곳인지·본부·비자 안내는 Misaeng이 직접 쓴 글이다 (기관 사이트 문구 복사 아님).
 * 회사 slug로 찾고, 요청 언어(ko · en · vi · zh-Hans · zh-Hant · ja · th) → en 순서로 고른다.
 *
 * 비자 문구는 확실한 것만: 미국 안 국제기구(유엔·세계은행·IMF 등) 직원은 보통 G-4, 인턴은 공고마다 다름.
 * 본부가 미국 밖이면 근무지 나라의 체류 자격이 필요하다는 것만 말한다.
 *
 * No runtime imports here, so `node --test` can load this file directly (orgIntros.test.mjs).
 */

type Text7 = { ko: string; en: string; vi: string; 'zh-Hans': string; 'zh-Hant': string; ja: string; th: string }

type VisaKind = 'g4' | 'abroad'

type OrgIntroSource = { hq: Text7; visa: VisaKind; about: Text7 }

/** 앱·API로 나가는 모양 (`orgIntro` on GET /api/postings/{id}) */
export type OrgIntro = {
  companySlug: string
  about: string
  headquarters: string
  visa: string
  /** 이 기관의 다른 공개 공고 수 (지금 공고 빼고) */
  otherPostings: number
}

const NEW_YORK: Text7 = {
  ko: '미국 뉴욕',
  en: 'New York, USA',
  vi: 'New York, Mỹ',
  'zh-Hans': '美国纽约',
  'zh-Hant': '美國紐約',
  ja: '米国ニューヨーク',
  th: 'นิวยอร์ก สหรัฐอเมริกา',
}

const WASHINGTON: Text7 = {
  ko: '미국 워싱턴 D.C.',
  en: 'Washington, D.C., USA',
  vi: 'Washington, D.C., Mỹ',
  'zh-Hans': '美国华盛顿特区',
  'zh-Hant': '美國華盛頓特區',
  ja: '米国ワシントンD.C.',
  th: 'วอชิงตัน ดี.ซี. สหรัฐอเมริกา',
}

const SONGDO: Text7 = {
  ko: '한국 인천 송도',
  en: 'Songdo, Incheon, South Korea',
  vi: 'Songdo, Incheon, Hàn Quốc',
  'zh-Hans': '韩国仁川松岛',
  'zh-Hant': '韓國仁川松島',
  ja: '韓国・仁川（松島）',
  th: 'ซงโด อินชอน เกาหลีใต้',
}

const SEOUL: Text7 = {
  ko: '한국 서울',
  en: 'Seoul, South Korea',
  vi: 'Seoul, Hàn Quốc',
  'zh-Hans': '韩国首尔',
  'zh-Hant': '韓國首爾',
  ja: '韓国・ソウル',
  th: 'โซล เกาหลีใต้',
}

const ROME: Text7 = {
  ko: '이탈리아 로마',
  en: 'Rome, Italy',
  vi: 'Rome, Ý',
  'zh-Hans': '意大利罗马',
  'zh-Hant': '義大利羅馬',
  ja: 'イタリア・ローマ',
  th: 'โรม อิตาลี',
}

const VISA: Record<VisaKind, Text7> = {
  g4: {
    ko: '미국 근무 직원은 보통 G-4 비자를 받아요. 인턴 비자 지원은 공고마다 달라요.',
    en: 'Staff working in the US usually hold a G-4 visa. Visa support for interns varies by posting.',
    vi: 'Nhân viên làm việc tại Mỹ thường được cấp visa G-4. Việc hỗ trợ visa cho thực tập sinh tùy từng tin tuyển dụng.',
    'zh-Hans': '在美国工作的职员通常持 G-4 签证。实习生的签证支持因职位而异。',
    'zh-Hant': '在美國工作的職員通常持 G-4 簽證。實習生的簽證支援依職缺而異。',
    ja: '米国で働く職員は通常 G-4 ビザを取得します。インターンのビザ支援は求人ごとに異なります。',
    th: 'พนักงานที่ทำงานในสหรัฐฯ มักได้รับวีซ่า G-4 ส่วนการสนับสนุนวีซ่าสำหรับนักศึกษาฝึกงานขึ้นอยู่กับแต่ละประกาศ',
  },
  abroad: {
    ko: '본부가 미국 밖에 있어, 근무지 나라의 체류 자격이 필요해요. 비자 지원은 공고마다 달라요.',
    en: 'Its headquarters is outside the US, so you need the right to live and work in the duty-station country. Visa support varies by posting.',
    vi: 'Trụ sở nằm ngoài nước Mỹ, nên bạn cần có quyền cư trú và làm việc tại quốc gia nơi làm việc. Việc hỗ trợ visa tùy từng tin tuyển dụng.',
    'zh-Hans': '总部不在美国，需要具备工作地所在国家的居留和工作资格。签证支持因职位而异。',
    'zh-Hant': '總部不在美國，需要具備工作地所在國家的居留與工作資格。簽證支援依職缺而異。',
    ja: '本部が米国外にあるため、勤務地の国での滞在・就労資格が必要です。ビザ支援は求人ごとに異なります。',
    th: 'สำนักงานใหญ่อยู่นอกสหรัฐฯ จึงต้องมีสิทธิ์พำนักและทำงานในประเทศที่ประจำการ การสนับสนุนวีซ่าขึ้นอยู่กับแต่ละประกาศ',
  },
}

const ORGS: Record<string, OrgIntroSource> = {
  un: {
    hq: NEW_YORK,
    visa: 'g4',
    about: {
      ko: '1945년에 세워진 국제기구로, 193개 회원국이 평화와 안보, 인권, 개발 문제를 함께 다뤄요. 뉴욕 본부 사무국에서는 정무, 경제, 법률, 홍보 등 여러 분야의 직원이 일해요.',
      en: 'Founded in 1945, the UN brings its 193 member states together on peace and security, human rights and development. Staff at the New York headquarters work across political affairs, economics, law, communications and more.',
      vi: 'Được thành lập năm 1945, Liên Hợp Quốc là nơi 193 quốc gia thành viên cùng giải quyết các vấn đề hòa bình, an ninh, nhân quyền và phát triển. Tại trụ sở New York, nhân viên làm việc trong nhiều lĩnh vực như chính trị, kinh tế, pháp lý và truyền thông.',
      'zh-Hans': '联合国成立于1945年，193个会员国在这里共同处理和平与安全、人权和发展问题。纽约总部秘书处的职员分布在政治、经济、法律、传播等多个领域。',
      'zh-Hant': '聯合國成立於1945年，193個會員國在這裡共同處理和平與安全、人權和發展議題。紐約總部秘書處的職員分布在政治、經濟、法律、傳播等多個領域。',
      ja: '1945年に設立された国際機関で、193の加盟国が平和と安全、人権、開発の課題に共に取り組んでいます。ニューヨーク本部の事務局では、政治、経済、法務、広報など幅広い分野の職員が働いています。',
      th: 'องค์การสหประชาชาติก่อตั้งในปี 1945 เป็นเวทีที่ 193 ประเทศสมาชิกร่วมกันดูแลเรื่องสันติภาพและความมั่นคง สิทธิมนุษยชน และการพัฒนา สำนักงานใหญ่ที่นิวยอร์กมีพนักงานทำงานในหลายสาขา เช่น การเมือง เศรษฐกิจ กฎหมาย และการสื่อสาร',
    },
  },
  undp: {
    hq: NEW_YORK,
    visa: 'g4',
    about: {
      ko: '유엔의 개발 전담 기구로, 170여 개 나라에서 빈곤 감소, 거버넌스, 기후 대응 사업을 지원해요. 본부는 뉴욕에 있고, 직원 대부분은 각 나라 사무소에서 일해요.',
      en: "The UN's lead development agency, supporting work on poverty reduction, governance and climate action in about 170 countries. It is headquartered in New York, and most staff work in country offices.",
      vi: 'Cơ quan chuyên trách phát triển của Liên Hợp Quốc, hỗ trợ các chương trình giảm nghèo, quản trị và ứng phó biến đổi khí hậu tại khoảng 170 quốc gia. Trụ sở đặt tại New York, phần lớn nhân viên làm việc ở các văn phòng quốc gia.',
      'zh-Hans': '联合国负责发展事务的主要机构，在约170个国家支持减贫、治理和气候行动项目。总部位于纽约，大多数职员在各国办事处工作。',
      'zh-Hant': '聯合國負責發展事務的主要機構，在約170個國家支持減貧、治理與氣候行動計畫。總部位於紐約，多數職員在各國辦事處工作。',
      ja: '国連の開発を担う中心機関で、約170か国で貧困削減、ガバナンス、気候変動対策を支援しています。本部はニューヨークにあり、職員の多くは各国事務所で働いています。',
      th: 'หน่วยงานหลักด้านการพัฒนาของสหประชาชาติ สนับสนุนงานลดความยากจน ธรรมาภิบาล และการรับมือการเปลี่ยนแปลงสภาพภูมิอากาศในราว 170 ประเทศ สำนักงานใหญ่อยู่ที่นิวยอร์ก และพนักงานส่วนใหญ่ทำงานในสำนักงานประจำประเทศ',
    },
  },
  unfpa: {
    hq: NEW_YORK,
    visa: 'g4',
    about: {
      ko: '성·재생산 건강과 인구 문제를 다루는 유엔 기구예요. 모성 건강, 가족계획, 성평등 사업을 150여 개 나라에서 지원해요.',
      en: 'The UN agency for sexual and reproductive health and population issues. It supports maternal health, family planning and gender equality programs in about 150 countries.',
      vi: 'Cơ quan Liên Hợp Quốc về sức khỏe sinh sản, sức khỏe tình dục và các vấn đề dân số. Quỹ hỗ trợ các chương trình sức khỏe bà mẹ, kế hoạch hóa gia đình và bình đẳng giới tại khoảng 150 quốc gia.',
      'zh-Hans': '负责性与生殖健康及人口问题的联合国机构，在约150个国家支持孕产妇健康、计划生育和性别平等项目。',
      'zh-Hant': '負責性與生殖健康及人口議題的聯合國機構，在約150個國家支持孕產婦健康、家庭計畫與性別平等計畫。',
      ja: '性と生殖に関する健康と人口問題を扱う国連機関です。約150か国で妊産婦の健康、家族計画、ジェンダー平等の取り組みを支援しています。',
      th: 'หน่วยงานของสหประชาชาติด้านอนามัยเจริญพันธุ์และประเด็นประชากร สนับสนุนงานด้านสุขภาพมารดา การวางแผนครอบครัว และความเท่าเทียมทางเพศในราว 150 ประเทศ',
    },
  },
  'un-women': {
    hq: NEW_YORK,
    visa: 'g4',
    about: {
      ko: '성평등과 여성 역량 강화를 전담하는 유엔 기구로, 2010년에 출범했어요. 각 나라 정부, 시민사회와 함께 정책과 현장 사업을 지원해요.',
      en: 'The UN entity dedicated to gender equality and the empowerment of women, launched in 2010. It works with governments and civil society on policy and on-the-ground programs.',
      vi: 'Tổ chức của Liên Hợp Quốc chuyên về bình đẳng giới và trao quyền cho phụ nữ, ra đời năm 2010. Tổ chức làm việc với chính phủ và xã hội dân sự các nước về chính sách và các chương trình thực địa.',
      'zh-Hans': '专门致力于性别平等和妇女赋权的联合国机构，于2010年成立。与各国政府和民间社会合作，推动政策和实地项目。',
      'zh-Hant': '專門致力於性別平等與婦女賦權的聯合國機構，於2010年成立。與各國政府和公民社會合作，推動政策與在地計畫。',
      ja: 'ジェンダー平等と女性のエンパワーメントを専門とする国連機関で、2010年に発足しました。各国の政府や市民社会と協力し、政策づくりと現場の事業を支援しています。',
      th: 'หน่วยงานของสหประชาชาติที่ดูแลเรื่องความเท่าเทียมทางเพศและการเสริมพลังสตรีโดยเฉพาะ ก่อตั้งในปี 2010 ทำงานร่วมกับรัฐบาลและภาคประชาสังคมทั้งด้านนโยบายและโครงการภาคสนาม',
    },
  },
  'green-climate-fund': {
    hq: SONGDO,
    visa: 'abroad',
    about: {
      ko: '개발도상국의 온실가스 감축과 기후 적응 사업에 자금을 지원하는 국제기금이에요. 파리협정 이행을 돕는 대표적인 기후 재원 중 하나예요.',
      en: 'An international fund that finances projects in developing countries to cut emissions and adapt to climate change. It is one of the main climate finance channels supporting the Paris Agreement.',
      vi: 'Quỹ quốc tế tài trợ cho các dự án giảm phát thải và thích ứng với biến đổi khí hậu tại các nước đang phát triển. Đây là một trong những kênh tài chính khí hậu chính hỗ trợ thực hiện Thỏa thuận Paris.',
      'zh-Hans': '为发展中国家的减排和气候适应项目提供资金的国际基金，是支持落实《巴黎协定》的主要气候融资渠道之一。',
      'zh-Hant': '為開發中國家的減排與氣候調適計畫提供資金的國際基金，是支持落實《巴黎協定》的主要氣候融資管道之一。',
      ja: '途上国の温室効果ガス削減と気候変動への適応事業に資金を提供する国際基金です。パリ協定の実施を支える代表的な気候資金の一つです。',
      th: 'กองทุนระหว่างประเทศที่ให้เงินสนับสนุนโครงการลดการปล่อยก๊าซเรือนกระจกและการปรับตัวต่อการเปลี่ยนแปลงสภาพภูมิอากาศในประเทศกำลังพัฒนา เป็นหนึ่งในช่องทางการเงินด้านสภาพภูมิอากาศหลักที่สนับสนุนความตกลงปารีส',
    },
  },
  gggi: {
    hq: SEOUL,
    visa: 'abroad',
    about: {
      ko: '개발도상국이 친환경 성장 전략을 세우고 실행하도록 돕는 국제기구로, 2012년에 국제기구로 출범했어요. 재생에너지, 지속가능한 도시, 녹색 금융 분야의 사업을 해요.',
      en: 'An international organization, established as such in 2012, that helps developing countries plan and carry out green growth strategies. Its work covers renewable energy, sustainable cities and green finance.',
      vi: 'Tổ chức quốc tế, chính thức thành lập năm 2012, giúp các nước đang phát triển xây dựng và thực hiện chiến lược tăng trưởng xanh. Các lĩnh vực hoạt động gồm năng lượng tái tạo, đô thị bền vững và tài chính xanh.',
      'zh-Hans': '帮助发展中国家制定并实施绿色增长战略的国际组织，于2012年正式成为国际组织。业务涵盖可再生能源、可持续城市和绿色金融。',
      'zh-Hant': '協助開發中國家制定並推動綠色成長策略的國際組織，於2012年正式成為國際組織。業務涵蓋再生能源、永續城市與綠色金融。',
      ja: '途上国のグリーン成長戦略の策定と実行を支援する国際機関で、2012年に国際機関として発足しました。再生可能エネルギー、持続可能な都市、グリーン金融の分野で事業を行っています。',
      th: 'องค์กรระหว่างประเทศที่ช่วยประเทศกำลังพัฒนาวางแผนและดำเนินยุทธศาสตร์การเติบโตสีเขียว ก่อตั้งเป็นองค์กรระหว่างประเทศในปี 2012 ทำงานด้านพลังงานหมุนเวียน เมืองยั่งยืน และการเงินสีเขียว',
    },
  },
  'world-bank': {
    hq: WASHINGTON,
    visa: 'g4',
    about: {
      ko: '개발도상국에 대출, 무상 원조, 정책 자문을 제공해 빈곤을 줄이는 국제금융기구예요. 경제학, 금융, 인프라, 교육 등 폭넓은 분야의 전문가가 일해요.',
      en: 'An international financial institution that fights poverty by providing loans, grants and policy advice to developing countries. Experts work there across economics, finance, infrastructure, education and more.',
      vi: 'Định chế tài chính quốc tế giảm nghèo bằng cách cung cấp khoản vay, viện trợ không hoàn lại và tư vấn chính sách cho các nước đang phát triển. Chuyên gia ở đây làm việc trong nhiều lĩnh vực như kinh tế, tài chính, hạ tầng và giáo dục.',
      'zh-Hans': '通过向发展中国家提供贷款、赠款和政策咨询来减少贫困的国际金融机构。这里的专家来自经济、金融、基础设施、教育等广泛领域。',
      'zh-Hant': '透過向開發中國家提供貸款、贈款與政策諮詢來減少貧窮的國際金融機構。這裡的專家來自經濟、金融、基礎建設、教育等廣泛領域。',
      ja: '途上国に融資、無償資金、政策助言を提供して貧困削減に取り組む国際金融機関です。経済学、金融、インフラ、教育など幅広い分野の専門家が働いています。',
      th: 'สถาบันการเงินระหว่างประเทศที่ช่วยลดความยากจนด้วยการให้เงินกู้ เงินช่วยเหลือ และคำปรึกษาด้านนโยบายแก่ประเทศกำลังพัฒนา มีผู้เชี่ยวชาญหลากหลายสาขา เช่น เศรษฐศาสตร์ การเงิน โครงสร้างพื้นฐาน และการศึกษา',
    },
  },
  ifc: {
    hq: WASHINGTON,
    visa: 'g4',
    about: {
      ko: '세계은행 그룹에서 민간 부문을 맡는 기관으로, 개발도상국 기업에 투자와 대출, 자문을 제공해요. 투자, 금융, 리스크 관리 분야 직무가 많아요.',
      en: 'The World Bank Group member focused on the private sector, investing in, lending to and advising companies in developing countries. Many roles are in investment, finance and risk management.',
      vi: 'Thành viên của Nhóm Ngân hàng Thế giới chuyên về khu vực tư nhân, đầu tư, cho vay và tư vấn cho doanh nghiệp tại các nước đang phát triển. Nhiều vị trí thuộc mảng đầu tư, tài chính và quản lý rủi ro.',
      'zh-Hans': '世界银行集团中专注私营部门的机构，向发展中国家的企业提供投资、贷款和咨询。投资、金融和风险管理类职位较多。',
      'zh-Hant': '世界銀行集團中專注民間部門的機構，向開發中國家的企業提供投資、貸款與諮詢。投資、金融與風險管理類職缺較多。',
      ja: '世界銀行グループで民間セクターを担う機関で、途上国の企業に投資・融資・助言を行っています。投資、金融、リスク管理の職種が多くあります。',
      th: 'สมาชิกของกลุ่มธนาคารโลกที่ดูแลภาคเอกชน ให้การลงทุน เงินกู้ และคำปรึกษาแก่บริษัทในประเทศกำลังพัฒนา ตำแหน่งงานส่วนใหญ่อยู่ในสายการลงทุน การเงิน และการบริหารความเสี่ยง',
    },
  },
  imf: {
    hq: WASHINGTON,
    visa: 'g4',
    about: {
      ko: '190개 회원국의 거시경제와 국제 금융 안정을 살피는 국제기구예요. 각 나라 경제 점검, 위기 때 금융 지원, 기술 지원을 하고, 경제학자 채용이 많아요.',
      en: "An international organization that watches over the macroeconomies of its 190 member countries and global financial stability. It reviews countries' economies, lends in a crisis and gives technical help, and it hires many economists.",
      vi: 'Tổ chức quốc tế theo dõi kinh tế vĩ mô của 190 quốc gia thành viên và sự ổn định tài chính toàn cầu. IMF đánh giá nền kinh tế các nước, hỗ trợ tài chính khi khủng hoảng, hỗ trợ kỹ thuật và tuyển nhiều nhà kinh tế học.',
      'zh-Hans': '关注190个成员国宏观经济和全球金融稳定的国际组织。它评估各国经济、在危机时提供资金并给予技术援助，经济学家岗位较多。',
      'zh-Hant': '關注190個成員國總體經濟與全球金融穩定的國際組織。它評估各國經濟、在危機時提供資金並給予技術援助，經濟學家職缺較多。',
      ja: '190の加盟国のマクロ経済と国際金融の安定を見守る国際機関です。各国経済の点検、危機時の金融支援、技術支援を行い、エコノミストの採用が多いのが特徴です。',
      th: 'องค์กรระหว่างประเทศที่ดูแลเศรษฐกิจมหภาคของ 190 ประเทศสมาชิกและเสถียรภาพทางการเงินโลก ทำหน้าที่ตรวจสอบเศรษฐกิจของแต่ละประเทศ ให้เงินช่วยเหลือยามวิกฤต และให้ความช่วยเหลือทางเทคนิค โดยรับนักเศรษฐศาสตร์จำนวนมาก',
    },
  },
  paho: {
    hq: WASHINGTON,
    visa: 'g4',
    about: {
      ko: '미주 지역의 공중보건을 다루는 국제기구로, 세계보건기구(WHO)의 미주 지역 사무소 역할도 해요. 감염병 대응, 예방접종, 보건 체계 강화를 지원해요.',
      en: 'The international public health organization for the Americas, which also serves as the World Health Organization’s regional office there. It supports disease response, immunization and stronger health systems.',
      vi: 'Tổ chức y tế công cộng quốc tế của châu Mỹ, đồng thời là văn phòng khu vực châu Mỹ của Tổ chức Y tế Thế giới (WHO). Tổ chức hỗ trợ ứng phó dịch bệnh, tiêm chủng và củng cố hệ thống y tế.',
      'zh-Hans': '负责美洲地区公共卫生的国际组织，同时也是世界卫生组织（WHO）的美洲区域办事处。支持传染病应对、疫苗接种和卫生体系建设。',
      'zh-Hant': '負責美洲地區公共衛生的國際組織，同時也是世界衛生組織（WHO）的美洲區域辦事處。支持傳染病應對、疫苗接種與衛生體系建設。',
      ja: '米州地域の公衆衛生を担う国際機関で、世界保健機関（WHO）の米州地域事務局も兼ねています。感染症対策、予防接種、保健医療体制の強化を支援しています。',
      th: 'องค์กรสาธารณสุขระหว่างประเทศของภูมิภาคอเมริกา ซึ่งทำหน้าที่เป็นสำนักงานภูมิภาคอเมริกาขององค์การอนามัยโลก (WHO) ด้วย สนับสนุนการรับมือโรคติดต่อ การฉีดวัคซีน และการเสริมความแข็งแรงของระบบสาธารณสุข',
    },
  },
  oas: {
    hq: WASHINGTON,
    visa: 'g4',
    about: {
      ko: '미주 35개 나라가 모인 지역 국제기구예요. 민주주의, 인권, 안보, 개발 협력을 함께 다뤄요.',
      en: 'A regional organization of the 35 countries of the Americas. Its members work together on democracy, human rights, security and development.',
      vi: 'Tổ chức khu vực gồm 35 quốc gia châu Mỹ. Các thành viên cùng hợp tác về dân chủ, nhân quyền, an ninh và phát triển.',
      'zh-Hans': '由美洲35个国家组成的区域性国际组织，成员国在民主、人权、安全和发展方面开展合作。',
      'zh-Hant': '由美洲35個國家組成的區域性國際組織，成員國在民主、人權、安全與發展方面合作。',
      ja: '米州の35か国が加盟する地域の国際機関です。民主主義、人権、安全保障、開発の分野で協力しています。',
      th: 'องค์กรระดับภูมิภาคของ 35 ประเทศในทวีปอเมริกา ประเทศสมาชิกร่วมมือกันด้านประชาธิปไตย สิทธิมนุษยชน ความมั่นคง และการพัฒนา',
    },
  },
  unicef: {
    hq: NEW_YORK,
    visa: 'g4',
    about: {
      ko: '전 세계 어린이의 생존과 보호, 교육을 위해 일하는 유엔 기구예요. 190여 개 나라와 지역에서 보건, 영양, 교육, 긴급 구호 사업을 해요.',
      en: "The UN agency working for children's survival, protection and education worldwide. It runs health, nutrition, education and emergency programs in more than 190 countries and territories.",
      vi: 'Cơ quan Liên Hợp Quốc hoạt động vì sự sống còn, bảo vệ và giáo dục trẻ em trên toàn thế giới. UNICEF triển khai các chương trình y tế, dinh dưỡng, giáo dục và cứu trợ khẩn cấp tại hơn 190 quốc gia và vùng lãnh thổ.',
      'zh-Hans': '致力于全球儿童生存、保护和教育的联合国机构，在190多个国家和地区开展卫生、营养、教育和紧急救援项目。',
      'zh-Hant': '致力於全球兒童生存、保護與教育的聯合國機構，在190多個國家和地區推動衛生、營養、教育與緊急救援計畫。',
      ja: '世界中の子どもの命、保護、教育のために活動する国連機関です。190以上の国と地域で保健、栄養、教育、緊急支援の事業を行っています。',
      th: 'หน่วยงานของสหประชาชาติที่ทำงานเพื่อการอยู่รอด การคุ้มครอง และการศึกษาของเด็กทั่วโลก ดำเนินงานด้านสุขภาพ โภชนาการ การศึกษา และการช่วยเหลือฉุกเฉินในกว่า 190 ประเทศและดินแดน',
    },
  },
  idb: {
    hq: WASHINGTON,
    visa: 'g4',
    about: {
      ko: '중남미와 카리브 지역 개발에 자금을 대는 지역 개발은행이에요. 인프라, 사회 정책, 기후 사업에 대출과 기술 지원을 해요.',
      en: 'A regional development bank financing development in Latin America and the Caribbean. It provides loans and technical support for infrastructure, social policy and climate projects.',
      vi: 'Ngân hàng phát triển khu vực tài trợ cho phát triển ở Mỹ Latinh và vùng Caribe. Ngân hàng cho vay và hỗ trợ kỹ thuật cho các dự án hạ tầng, chính sách xã hội và khí hậu.',
      'zh-Hans': '为拉丁美洲和加勒比地区发展提供资金的区域开发银行，为基础设施、社会政策和气候项目提供贷款和技术支持。',
      'zh-Hant': '為拉丁美洲與加勒比海地區發展提供資金的區域開發銀行，為基礎建設、社會政策與氣候計畫提供貸款與技術支援。',
      ja: '中南米・カリブ地域の開発に資金を提供する地域開発銀行です。インフラ、社会政策、気候変動対策の事業に融資と技術支援を行っています。',
      th: 'ธนาคารพัฒนาระดับภูมิภาคที่ให้เงินทุนเพื่อการพัฒนาในละตินอเมริกาและแคริบเบียน ให้เงินกู้และความช่วยเหลือทางเทคนิคแก่โครงการโครงสร้างพื้นฐาน นโยบายสังคม และสภาพภูมิอากาศ',
    },
  },
  wfp: {
    hq: ROME,
    visa: 'abroad',
    about: {
      ko: '기아를 없애기 위해 긴급 식량 지원과 영양 사업을 하는 유엔 기구예요. 2020년 노벨평화상을 받았어요.',
      en: 'The UN agency fighting hunger through emergency food assistance and nutrition programs. It received the Nobel Peace Prize in 2020.',
      vi: 'Cơ quan Liên Hợp Quốc chống nạn đói thông qua hỗ trợ lương thực khẩn cấp và các chương trình dinh dưỡng. WFP được trao Giải Nobel Hòa bình năm 2020.',
      'zh-Hans': '通过紧急粮食援助和营养项目消除饥饿的联合国机构，曾获2020年诺贝尔和平奖。',
      'zh-Hant': '透過緊急糧食援助與營養計畫消除飢餓的聯合國機構，曾獲2020年諾貝爾和平獎。',
      ja: '緊急食料支援と栄養改善の事業で飢餓の解消に取り組む国連機関です。2020年にノーベル平和賞を受賞しました。',
      th: 'หน่วยงานของสหประชาชาติที่ต่อสู้กับความหิวโหยผ่านความช่วยเหลือด้านอาหารฉุกเฉินและโครงการโภชนาการ ได้รับรางวัลโนเบลสาขาสันติภาพในปี 2020',
    },
  },
}

const pick = (text: Text7, locale: string): string => (text as Record<string, string>)[locale] || text.en

/** 이 회사 slug에 기관 소개가 있는지 */
export function hasOrgIntro(slug: string): boolean {
  return Object.prototype.hasOwnProperty.call(ORGS, String(slug || '').trim().toLowerCase())
}

/** 기관 소개 (없으면 null). locale은 앱의 `x-locale` (ko · en · vi · zh-Hans · zh-Hant · ja · th), 그 밖은 en. */
export function orgIntroFor(slug: string, locale: string, otherPostings: number): OrgIntro | null {
  const key = String(slug || '').trim().toLowerCase()
  const org = Object.prototype.hasOwnProperty.call(ORGS, key) ? ORGS[key] : undefined
  if (!org) return null
  return {
    companySlug: key,
    about: pick(org.about, locale),
    headquarters: pick(org.hq, locale),
    visa: pick(VISA[org.visa], locale),
    otherPostings: Math.max(0, Math.floor(otherPostings) || 0),
  }
}

/** 소개가 있는 기관 slug 전부 (테스트) */
export const ORG_INTRO_SLUGS = Object.keys(ORGS)
