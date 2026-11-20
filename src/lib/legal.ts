import type { Lang } from '@/lib/i18n';

export type LegalSection = {
  heading: string;
  body: string[];
};

export type LegalDoc = {
  title: string;
  subtitle: string;
  updated: string;
  sections: LegalSection[];
  contactTitle: string;
  contactBody: string;
};

const updatedAr = 'آخر تحديث: 21 أكتوبر 2026';
const updatedFr = 'Dernière mise à jour : 21 octobre 2026';
const updatedEn = 'Last updated: October 21, 2026';

export const privacyContent: Record<Lang, LegalDoc> = {
  ar: {
    title: 'سياسة الخصوصية',
    subtitle: 'كيف نجمع بياناتك ونحميها ونستخدمها في DZ Marine.',
    updated: updatedAr,
    sections: [
      {
        heading: 'من نحن',
        body: [
          'DZ Marine منصة إعلانات ومتاجر بحرية جزائرية. تتيح للمستخدمين نشر الإعلانات، وإدارة المتاجر، والتواصل مع البائعين والمشترين.',
          'نحن لسنا طرفاً في أي عملية بيع أو شراء تتم عبر المنصة، ولا نتحكم في جودة المنتجات أو صحة الإعلانات.',
        ],
      },
      {
        heading: 'البيانات التي نجمعها',
        body: [
          'بيانات الحساب: الاسم الكامل، البريد الإلكتروني، صورة الحساب إن اخترت التسجيل عبر Google، واللغة المفضلة.',
          'بيانات الإعلانات والمتاجر: العنوان، الوصف، السعر، الموقع، الصور، رقم الهاتف الذي تختاره للتواصل.',
          'بيانات التفاعل: الرسائل، التعليقات، التقييمات، المفضلة، والإبلاغات.',
          'بيانات تقنية: عنوان IP وسجلات الوصول لدى مزود الاستضافة، ونوع المتصفح والجهاز، لأغراض الأمان وتشغيل الخدمة.',
        ],
      },
      {
        heading: 'الغرض من المعالجة',
        body: [
          'نعالج بياناتك لتشغيل المنصة وعرض الإعلانات وتمكين التواصل بين المستخدمين، وإدارة الاشتراكات والمدفوعات، ومكافحة الاحتيال والإساءة، وتحسين تجربة الاستخدام.',
          'تتم المعالجة وفقاً للقانون الجزائري 18-07 المتعلق بحماية المعطيات الشخصية، ولأغراض مشروعة مرتبطة بالخدمة التي طلبتها.',
        ],
      },
      {
        heading: 'المشاركة والإفصاح',
        body: [
          'نستخدم Supabase لاستضافة قاعدة البيانات والتخزين والمصادقة، وقد نستخدم Google لتسجيل الدخول الاختياري. هؤلاء المزودون يعالجون البيانات نيابة عنا وفق شروطهم الأمنية.',
          'لا نبيع بياناتك الشخصية. لا نكشفها إلا إذا أوجب القانون ذلك أو لحماية حقوق المنصة ومستخدميها.',
          'رقم الهاتف الذي تختاره لا يظهر إلا للمستخدمين المسجلين عند ضغطهم على «إظهار رقم الهاتف» في إعلان معتمد.',
        ],
      },
      {
        heading: 'مدة الاحتفاظ',
        body: [
          'نحتفظ ببيانات الحساب طالما كان الحساب نشطاً. عند حذف الحساب نحذف البيانات أو نجعلها غير قابلة للتعريف خلال مدة معقولة.',
          'قد نحتفظ ببعض السجلات لفترة أطول عند وجود التزام قانوني، مثل سجلات المدفوعات، أو في نسخ احتياطية مشفرة لمدة محدودة.',
        ],
      },
      {
        heading: 'حقوقك',
        body: [
          'لديك الحق في الوصول إلى بياناتك وتصحيحها وحذفها وتقييد معالجتها والاعتراض عليها، وفقاً للقانون المعمول به.',
          'يمكنك ممارسة هذه الحقوق بمراسلتنا على Alphawisky1990@gmail.com. قد نطلب معلومات إضافية للتحقق من هويتك قبل تنفيذ الطلب.',
        ],
      },
      {
        heading: 'التخزين المحلي وملفات التتبع',
        body: [
          'نستخدم التخزين المحلي في متصفحك لحفظ الجلسة واللغة والوضع الداكن والمفضلة، والتخزين المؤقت للجلسة لعدّ مشاهدات الإعلانات مرة واحدة.',
          'لا نستخدم ملفات تعريف إعلانية أو أدوات تتبع تابعة لجهات خارجية. أي تحليلات مستقبلية ستكون مجمعة ومجهولة الهوية.',
        ],
      },
      {
        heading: 'الأمان والتحديثات',
        body: [
          'نستخدم تشفير النقل TLS، وسياسات أمان على مستوى الصفوف في قاعدة البيانات، ونظام مصادقة يديره Supabase. لا نطّلع على كلمات المرور لأنها تُخزَّن مشفرة.',
          'قد نحدّث هذه السياسة عند تغيير الخدمة أو المتطلبات القانونية، وسننشر النسخة الجديدة مع تاريخ التحديث.',
        ],
      },
    ],
    contactTitle: 'للاستفسار أو ممارسة حقوقك',
    contactBody:
      'راسلنا على Alphawisky1990@gmail.com وسنرد خلال مدة معقولة. يمكنك أيضاً تقديم شكوى إلى السلطة الوطنية لحماية المعطيات الشخصية في الجزائر.',
  },
  fr: {
    title: 'Politique de confidentialité',
    subtitle: 'Comment DZ Marine collecte, protège et utilise vos données.',
    updated: updatedFr,
    sections: [
      {
        heading: 'Qui sommes-nous',
        body: [
          "DZ Marine est une marketplace maritime algérienne dédiée aux annonces et aux boutiques. Elle permet de publier des annonces, de gérer une boutique et de contacter vendeurs et acheteurs.",
          "Nous ne sommes pas partie aux transactions conclues via la plateforme et ne contrôlons ni la qualité des produits ni l'exactitude des annonces.",
        ],
      },
      {
        heading: 'Données collectées',
        body: [
          "Données de compte : nom complet, adresse e-mail, photo de profil si vous vous connectez avec Google, langue préférée.",
          "Données d'annonces et de boutiques : titre, description, prix, localisation, photos et numéro de téléphone choisi.",
          'Données d’interaction : messages, commentaires, avis, favoris et signalements.',
          "Données techniques : adresse IP, journaux d'accès de l'hébergeur, type de navigateur et d'appareil, pour la sécurité et le fonctionnement du service.",
        ],
      },
      {
        heading: 'Finalités du traitement',
        body: [
          "Faire fonctionner la plateforme, afficher les annonces, permettre la mise en relation, gérer les abonnements et paiements, lutter contre la fraude et les abus, et améliorer l'expérience utilisateur.",
          "Le traitement respecte la loi algérienne 18-07 relative à la protection des données personnelles et repose sur des finalités légitimes liées au service demandé.",
        ],
      },
      {
        heading: 'Partage et divulgation',
        body: [
          "Nous utilisons Supabase pour l'hébergement de la base de données, du stockage et de l'authentification, et éventuellement Google pour la connexion. Ces prestataires traitent les données pour notre compte selon leurs garanties de sécurité.",
          'Nous ne vendons pas vos données personnelles. Elles ne sont divulguées que si la loi l’exige ou pour protéger les droits de la plateforme et de ses utilisateurs.',
          "Le numéro de téléphone choisi n'est visible que par les utilisateurs connectés qui cliquent sur « Afficher le téléphone » sur une annonce approuvée.",
        ],
      },
      {
        heading: 'Durée de conservation',
        body: [
          'Les données de compte sont conservées tant que le compte est actif. En cas de suppression, elles sont effacées ou anonymisées dans un délai raisonnable.',
          "Certains journaux peuvent être conservés plus longtemps en cas d'obligation légale, notamment les paiements, ou dans des sauvegardes chiffrées pour une durée limitée.",
        ],
      },
      {
        heading: 'Vos droits',
        body: [
          "Vous disposez d'un droit d'accès, de rectification, d'effacement, de limitation et d'opposition, conformément à la loi applicable.",
          'Pour exercer ces droits, écrivez-nous à Alphawisky1990@gmail.com. Une vérification d’identité peut être demandée avant le traitement de la demande.',
        ],
      },
      {
        heading: 'Stockage local et traceurs',
        body: [
          "Nous utilisons le stockage local du navigateur pour la session, la langue, le thème sombre et les favoris, ainsi que le stockage de session pour compter une vue par annonce.",
          "Nous n'utilisons ni cookies publicitaires ni outils de suivi tiers. D'éventuelles analyses futures seront agrégées et anonymisées.",
        ],
      },
      {
        heading: 'Sécurité et mises à jour',
        body: [
          "Nous utilisons le chiffrement TLS, des politiques de sécurité au niveau des lignes dans la base de données et l'authentification gérée par Supabase. Les mots de passe ne sont jamais lisibles car ils sont stockés de façon chiffrée.",
          "Cette politique peut être mise à jour en cas d'évolution du service ou des obligations légales. La nouvelle version sera publiée avec sa date de mise à jour.",
        ],
      },
    ],
    contactTitle: 'Questions ou exercice de vos droits',
    contactBody:
      "Écrivez-nous à Alphawisky1990@gmail.com ; nous répondrons dans un délai raisonnable. Vous pouvez également saisir l'Autorité nationale de protection des données personnelles en Algérie.",
  },
  en: {
    title: 'Privacy Policy',
    subtitle: 'How DZ Marine collects, protects and uses your data.',
    updated: updatedEn,
    sections: [
      {
        heading: 'Who we are',
        body: [
          'DZ Marine is an Algerian maritime marketplace for listings and stores. It lets users publish listings, manage a store, and contact sellers and buyers.',
          'We are not a party to any transaction made through the platform and do not control product quality or the accuracy of listings.',
        ],
      },
      {
        heading: 'Data we collect',
        body: [
          'Account data: full name, email address, profile picture if you sign in with Google, and preferred language.',
          'Listing and store data: title, description, price, location, photos, and the phone number you choose to display.',
          'Interaction data: messages, comments, reviews, favorites, and reports.',
          'Technical data: IP address, hosting access logs, browser and device type, for security and service operation.',
        ],
      },
      {
        heading: 'Why we process data',
        body: [
          'To operate the platform, display listings, enable contact between users, manage subscriptions and payments, prevent fraud and abuse, and improve the user experience.',
          'Processing follows Algerian Law 18-07 on the protection of personal data and relies on legitimate purposes related to the service you requested.',
        ],
      },
      {
        heading: 'Sharing and disclosure',
        body: [
          'We use Supabase for database hosting, storage, and authentication, and optionally Google for sign-in. These providers process data on our behalf under their security terms.',
          'We do not sell your personal data. We disclose it only when required by law or to protect the rights of the platform and its users.',
          'The phone number you choose is shown only to signed-in users who press “Show phone” on an approved listing.',
        ],
      },
      {
        heading: 'Retention',
        body: [
          'Account data is kept while the account is active. When an account is deleted, data is erased or anonymized within a reasonable period.',
          'Some records may be kept longer where legally required, such as payment records, or in encrypted backups for a limited time.',
        ],
      },
      {
        heading: 'Your rights',
        body: [
          'You have the right to access, correct, delete, restrict, and object to the processing of your data under applicable law.',
          'To exercise these rights, email Alphawisky1990@gmail.com. We may ask for additional information to verify your identity before acting on a request.',
        ],
      },
      {
        heading: 'Local storage and trackers',
        body: [
          'We use browser local storage for your session, language, dark theme, and favorites, and session storage to count one view per listing.',
          'We do not use advertising cookies or third-party tracking tools. Any future analytics will be aggregated and anonymized.',
        ],
      },
      {
        heading: 'Security and updates',
        body: [
          'We use TLS transport encryption, row-level security policies in the database, and authentication managed by Supabase. Passwords are never readable because they are stored hashed.',
          'We may update this policy when the service or legal requirements change. The new version will be published with its update date.',
        ],
      },
    ],
    contactTitle: 'Questions or exercising your rights',
    contactBody:
      'Email us at Alphawisky1990@gmail.com and we will respond within a reasonable period. You may also lodge a complaint with the Algerian National Authority for the Protection of Personal Data.',
  },
};

export const termsContent: Record<Lang, LegalDoc> = {
  ar: {
    title: 'شروط الاستخدام',
    subtitle: 'القواعد التي تنظم استخدامك لمنصة DZ Marine.',
    updated: updatedAr,
    sections: [
      {
        heading: 'قبول الشروط',
        body: [
          'باستخدامك DZ Marine أو إنشاء حساب أو نشر إعلان، فإنك توافق على هذه الشروط وسياسة الخصوصية. إذا لم توافق، يرجى عدم استخدام المنصة.',
        ],
      },
      {
        heading: 'طبيعة الخدمة',
        body: [
          'DZ Marine وسيط تقني يتيح نشر الإعلانات والتواصل بين المستخدمين وإدارة المتاجر. نحن لا نبيع المنتجات ولا نضمن وجودها أو جودتها أو مطابقتها للوصف.',
          'أي اتفاق أو دفع أو تسليم يتم بين المستخدمين هو مسؤوليتهم المباشرة، وننصح بالتحقق من المنتج والبائع قبل الدفع.',
        ],
      },
      {
        heading: 'الحساب وأهليته',
        body: [
          'يجب أن تكون بعمر 18 سنة على الأقل، وأن تقدم معلومات صحيحة ومحدثة. أنت مسؤول عن سرية كلمة المرور وعن كل نشاط يتم عبر حسابك.',
          'لا يجوز إنشاء حسابات متعددة للتهرب من القيود أو التقييد، ويحق لنا تعليق أو إغلاق أي حساب يخالف هذه الشروط.',
        ],
      },
      {
        heading: 'قواعد نشر الإعلانات',
        body: [
          'يُمنع نشر: المحتوى الاحتيالي أو المضلل، المنتجات أو الخدمات غير القانونية، الأسلحة والمتفجرات، المحتوى المسيء أو التمييزي، انتهاك حقوق الملكية الفكرية، أو استخدام أرقام هواتف وصور دون إذن.',
          'يُمنع تكرار الإعلانات أو التلاعب بالأسعار أو استخدام المنصة لإرسال رسائل مزعجة. يجب أن يكون لكل إعلان صور حقيقية ووصف دقيق.',
        ],
      },
      {
        heading: 'المراجعة والإزالة',
        body: [
          'تخضع الإعلانات للمراجعة قبل النشر. يحق لنا رفض أو حذف أو تعليق أي إعلان أو حساب يخالف الشروط أو القانون، دون إشعار مسبق في الحالات العاجلة.',
          'قرارات المراجعة لا تُنشئ أي حق في النشر، ويمكنك التواصل مع الإدارة للاستفسار عن سبب الرفض.',
        ],
      },
      {
        heading: 'الاشتراكات والمدفوعات',
        body: [
          'تُعرض أسعار الخطط والترويج بالدينار الجزائري. تُفعَّل الخطة المدفوعة بعد تأكيد الدفع من الإدارة، وتُطبَّق مدة الترويج المحددة عند الشراء.',
          'الاسترداد ممكن حسب حالة الطلب وسياسة المنصة. لا تُرد المبالغ مقابل خدمات تم تنفيذها بالكامل، ما لم يقتضِ القانون خلاف ذلك.',
        ],
      },
      {
        heading: 'حدود المسؤولية',
        body: [
          'نقدم المنصة «كما هي» دون ضمانات صريحة أو ضمنية بشأن دقة الإعلانات أو استمرارية الخدمة. لا نتحمل مسؤولية الخسائر الناتجة عن تعاملات بين المستخدمين أو عن محتوى ينشره المستخدمون.',
          'نبذل جهداً معقولاً للحفاظ على أمان المنصة، لكننا لا نضمن خلوها من الأخطاء أو الانقطاعات.',
        ],
      },
      {
        heading: 'الإبلاغ عن المخالفات',
        body: [
          'يمكنك الإبلاغ عن أي إعلان أو مستخدم مخالف عبر زر «إبلاغ» أو بمراسلة الإدارة. سنراجع البلاغات ونتخذ الإجراء المناسب.',
        ],
      },
      {
        heading: 'القانون والتعديلات',
        body: [
          'تخضع هذه الشروط للقانون الجزائري، وتختص المحاكم الجزائرية بأي نزاع. قد نحدّث الشروط وسننشر النسخة الجديدة مع تاريخ التحديث.',
          'استمرارك في استخدام المنصة بعد نشر التحديث يعني موافقتك على الشروط الجديدة.',
        ],
      },
    ],
    contactTitle: 'التواصل مع الإدارة',
    contactBody: 'لأي سؤال حول هذه الشروط أو للإبلاغ عن مخالفة: Alphawisky1990@gmail.com.',
  },
  fr: {
    title: "Conditions d'utilisation",
    subtitle: 'Les règles qui encadrent votre utilisation de DZ Marine.',
    updated: updatedFr,
    sections: [
      {
        heading: 'Acceptation des conditions',
        body: [
          "En utilisant DZ Marine, en créant un compte ou en publiant une annonce, vous acceptez les présentes conditions et la politique de confidentialité. Si vous n'êtes pas d'accord, veuillez ne pas utiliser la plateforme.",
        ],
      },
      {
        heading: 'Nature du service',
        body: [
          "DZ Marine est un intermédiaire technique qui permet de publier des annonces, de mettre en relation les utilisateurs et de gérer des boutiques. Nous ne vendons pas les produits et ne garantissons ni leur existence, ni leur qualité, ni leur conformité à la description.",
          "Tout accord, paiement ou livraison entre utilisateurs relève de leur responsabilité directe. Vérifiez le produit et le vendeur avant tout paiement.",
        ],
      },
      {
        heading: 'Compte et éligibilité',
        body: [
          "Vous devez avoir au moins 18 ans et fournir des informations exactes et à jour. Vous êtes responsable de la confidentialité de votre mot de passe et de toute activité effectuée via votre compte.",
          "La création de comptes multiples pour contourner des restrictions est interdite. Nous pouvons suspendre ou fermer tout compte enfreignant ces conditions.",
        ],
      },
      {
        heading: "Règles de publication",
        body: [
          "Il est interdit de publier : du contenu frauduleux ou trompeur, des produits ou services illégaux, des armes et explosifs, du contenu offensant ou discriminatoire, des contenus portant atteinte à la propriété intellectuelle, ou des numéros et photos utilisés sans autorisation.",
          "La duplication d'annonces, la manipulation des prix et le spam sont interdits. Chaque annonce doit contenir des photos réelles et une description exacte.",
        ],
      },
      {
        heading: 'Modération et retrait',
        body: [
          "Les annonces sont modérées avant publication. Nous pouvons refuser, supprimer ou suspendre toute annonce ou tout compte non conforme aux conditions ou à la loi, sans préavis en cas d'urgence.",
          "La modération ne crée aucun droit à la publication. Vous pouvez contacter l'administration pour connaître le motif d'un refus.",
        ],
      },
      {
        heading: 'Abonnements et paiements',
        body: [
          "Les prix des abonnements et des mises en avant sont affichés en dinars algériens. Une offre payante est activée après confirmation du paiement par l'administration, pour la durée indiquée lors de l'achat.",
          "Les remboursements sont possibles selon l'état de la commande et la politique de la plateforme. Les services entièrement exécutés ne sont pas remboursés, sauf obligation légale contraire.",
        ],
      },
      {
        heading: 'Limitation de responsabilité',
        body: [
          "La plateforme est fournie « en l'état », sans garantie expresse ou implicite quant à l'exactitude des annonces ou à la continuité du service. Nous ne sommes pas responsables des pertes résultant de transactions entre utilisateurs ou du contenu publié par ceux-ci.",
          "Nous mettons en œuvre des efforts raisonnables pour sécuriser la plateforme, sans garantir l'absence d'erreurs ou d'interruptions.",
        ],
      },
      {
        heading: 'Signalement des infractions',
        body: [
          "Vous pouvez signaler toute annonce ou tout utilisateur non conforme via le bouton « Signaler » ou en contactant l'administration. Les signalements sont examinés et les mesures appropriées sont prises.",
        ],
      },
      {
        heading: 'Droit applicable et modifications',
        body: [
          "Les présentes conditions sont régies par le droit algérien et les tribunaux algériens sont compétents pour tout litige. Nous pouvons les mettre à jour et publierons la nouvelle version avec sa date.",
          "La poursuite de l'utilisation de la plateforme après publication vaut acceptation des nouvelles conditions.",
        ],
      },
    ],
    contactTitle: "Contacter l'administration",
    contactBody: 'Pour toute question sur ces conditions ou pour signaler une infraction : Alphawisky1990@gmail.com.',
  },
  en: {
    title: 'Terms of Use',
    subtitle: 'The rules governing your use of the DZ Marine platform.',
    updated: updatedEn,
    sections: [
      {
        heading: 'Acceptance of terms',
        body: [
          'By using DZ Marine, creating an account, or publishing a listing, you agree to these terms and the Privacy Policy. If you do not agree, please do not use the platform.',
        ],
      },
      {
        heading: 'Nature of the service',
        body: [
          'DZ Marine is a technical intermediary that lets users publish listings, contact each other, and manage stores. We do not sell products and do not guarantee their existence, quality, or conformity with the description.',
          'Any agreement, payment, or delivery between users is their direct responsibility. Verify the product and the seller before paying.',
        ],
      },
      {
        heading: 'Account and eligibility',
        body: [
          'You must be at least 18 years old and provide accurate, up-to-date information. You are responsible for keeping your password confidential and for all activity on your account.',
          'Creating multiple accounts to bypass restrictions is prohibited. We may suspend or close any account that violates these terms.',
        ],
      },
      {
        heading: 'Listing rules',
        body: [
          'You may not publish fraudulent or misleading content, illegal products or services, weapons or explosives, offensive or discriminatory content, content infringing intellectual property, or phone numbers and photos used without permission.',
          'Duplicate listings, price manipulation, and spam are prohibited. Every listing must contain real photos and an accurate description.',
        ],
      },
      {
        heading: 'Moderation and removal',
        body: [
          'Listings are reviewed before publication. We may reject, delete, or suspend any listing or account that violates these terms or the law, without prior notice in urgent cases.',
          'Moderation decisions do not create a right to publication. You may contact the administration to ask about the reason for a rejection.',
        ],
      },
      {
        heading: 'Subscriptions and payments',
        body: [
          'Subscription and promotion prices are shown in Algerian dinars. A paid plan is activated after payment confirmation by the administration, for the duration stated at purchase.',
          'Refunds are available depending on the order status and the platform policy. Fully performed services are non-refundable unless required by law.',
        ],
      },
      {
        heading: 'Limitation of liability',
        body: [
          'The platform is provided “as is”, without express or implied warranties regarding the accuracy of listings or service continuity. We are not liable for losses arising from transactions between users or from user-generated content.',
          'We take reasonable steps to secure the platform but do not guarantee that it will be error-free or uninterrupted.',
        ],
      },
      {
        heading: 'Reporting violations',
        body: [
          'You can report any non-compliant listing or user through the “Report” button or by contacting the administration. Reports are reviewed and appropriate action is taken.',
        ],
      },
      {
        heading: 'Governing law and changes',
        body: [
          'These terms are governed by Algerian law, and Algerian courts have jurisdiction over any dispute. We may update them and will publish the new version with its date.',
          'Continued use of the platform after an update constitutes acceptance of the new terms.',
        ],
      },
    ],
    contactTitle: 'Contact the administration',
    contactBody: 'For any question about these terms or to report a violation: Alphawisky1990@gmail.com.',
  },
};
