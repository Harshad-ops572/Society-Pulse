export type Language = 'en' | 'hi';

export const translations = {
  en: {
    appName: 'SocietyPulse',
    tagline: 'AI Complaint Triage for Housing Societies',
    subline: 'Report. Prioritise. Resolve.',
    hindiSubline: 'शिकायत दर्ज करें, समाधान पाएं',
    navReport: 'Report Issue',
    navTrack: 'Track Status',
    navDashboard: 'Dashboard',
    navLogin: 'Committee Login',
    navLogout: 'Sign Out',
    navAdmin: 'Settings',

    // Hero
    heroTitle: 'Triage and track society issues in one place.',
    heroDescription:
      'Residents report in English, Hindi, or Hinglish via voice, photo, or text. Automated triage categorises issues, checks for duplicates, and gives committee volunteers a focused daily digest.',
    heroReportCta: 'Report an issue',
    heroSecondaryCta: 'See how triage works',
    heroTrackCta: 'Track a complaint',
    heroDashboardCta: 'Committee Dashboard',

    // How it works
    howItWorksTitle: 'How SocietyPulse Works',
    howItWorksSubtitle: 'Three straightforward steps from complaint to resolution.',
    howStep1Title: '1. Report',
    howStep1Desc: 'Speak in Hindi/Hinglish, type, or attach a photo. No app download required.',
    howStep2Title: '2. AI triages',
    howStep2Desc: 'Automated triage categorises urgency, checks for duplicates, and flags safety keywords. Falls back to rule-based triage if AI is unavailable.',
    howStep3Title: '3. Committee resolves',
    howStep3Desc: 'Volunteers review a prioritised daily digest, assign work, and share status updates on your tracking link.',

    // Demo & empty states
    demoDataBadge: 'Demo data',
    mixedDemoDataBadge: 'Includes demo data',
    noOpenIssuesTitle: 'No open issues. All clear',
    noOpenIssuesDesc: 'There are no unresolved complaints right now.',

    // Privacy & Trust
    trustBadge: 'Resident Privacy & Control',
    trustTitle: 'Built for society trust and privacy',
    trustSubtitle: 'Clear safeguards for resident details and full control for committee volunteers.',
    trustItem1Title: 'Role-Based Access Control',
    trustItem1Desc: 'Admins, committee members, and demo evaluators have separate permissions. Unauthenticated visitors cannot view resident records.',
    trustItem2Title: 'Phone Numbers Masked',
    trustItem2Desc: 'Resident phone numbers are omitted from public feeds and masked in demo evaluator mode.',
    trustItem3Title: 'One-Click Human Override',
    trustItem3Desc: 'Every AI decision can be overridden in one click. Committee volunteers always make the final call.',
    trustItem4Title: 'Rule-Based Fallback',
    trustItem4Desc: 'When the external AI service is unavailable, a built-in rule engine still records and classifies complaints.',

    // Final CTA (Resident)
    finalCtaTitle: 'Have an issue in your building or wing?',
    finalCtaDesc: 'Submit a report in English, Hindi, or Hinglish without downloading an app, and track updates using your complaint ID.',

    // Separate Committee section
    forCommitteesBadge: 'For Committees',
    forCommitteesTitle: 'Manage your society without digging through group chats',
    forCommitteesDesc: 'Sign in to review the daily digest, assign technicians, and export records. Evaluators can explore the dashboard with sample data.',
    tryAsCommittee: 'Try as committee member',
    enteringDemo: 'Entering Demo...',
    committeeLoginCta: 'Committee Login',

    // Footer
    footerTagline: 'Multilingual complaint triage and tracking built for residential housing societies.',
    footerStatus: 'Triage service active',
    footerQuickActions: 'Quick Actions',
    footerHelplineTitle: 'Society Helpline',
    footerPrivacyTitle: 'Resident Privacy',
    footerPrivacyDesc: 'Complaints are accessible only to authorised committee members and assigned technicians. Public views show aggregate counts only.',
    footerBottomNote: 'Built for volunteer managing committees.',

    // Categories
    categoriesTitle: 'Common Issue Categories',
    catWater: 'Water Supply',
    catLift: 'Elevator / Lift',
    catParking: 'Parking & Vehicles',
    catNoise: 'Noise & Disturbance',
    catCleaning: 'Housekeeping & Waste',
    catElectrical: 'Electrical & Lighting',
    catSecurity: 'Security & Access',
    catOther: 'General Maintenance',

    // Stats
    statOpen: 'Active Issues',
    statResolved: 'Resolved This Month',
    statAvgTime: 'Avg Resolution Time',
    statSatisfaction: 'Resident Satisfaction',

    // Wizard
    wizardStep1: '1. What happened?',
    wizardStep2: '2. Where & who?',
    wizardStep3: '3. Review & submit',
    textPlaceholder: 'e.g., 3rd floor corridor light is sparking, or "Lift B band hai subah se"...',
    holdToRecord: 'Hold to record voice',
    recording: 'Listening... release to send',
    speechNotSupported: "Voice isn't supported on this browser, please type your complaint.",
    languageToggleLabel: 'Voice Language:',
    photoUploadTitle: 'Attach Photo (Optional)',
    photoUploadHint: 'Click to upload or drag & drop (Max 1MB, compressed automatically)',
    removePhoto: 'Remove photo',

    // Step 2
    wingLabel: 'Wing',
    flatLabel: 'Flat Number',
    commonAreaLabel: 'Common Area (If outside flat)',
    nameLabel: 'Your Name',
    namePlaceholder: 'e.g. Rahul Sharma',
    phoneLabel: 'Phone Number (Optional)',
    phonePlaceholder: 'e.g. 9876543210 (for SMS/WhatsApp update)',

    // Step 3
    aiPreviewTitle: 'AI Triage Preview',
    aiPreviewDesc: 'Our AI analysed your report. You can review or adjust before submitting.',
    detectedCategory: 'Detected Category',
    urgencyLevel: 'Assessed Urgency',
    safetyRiskNotice: 'Safety alert flagged: This complaint will be highlighted immediately for the team.',
    submitButton: 'Submit Complaint',
    submitting: 'Submitting & Triaging...',

    // Success
    complaintSubmitted: 'Complaint Registered Successfully!',
    yourComplaintId: 'Your Complaint ID',
    copyId: 'Copy ID',
    copied: 'Copied!',
    trackNow: 'Track Status Now',
    submitAnother: 'Submit Another Complaint',

    // Track
    trackTitle: 'Track Your Complaint',
    trackSubtitle: 'Enter your Complaint ID and Flat Number to view live progress.',
    trackIdLabel: 'Complaint ID',
    trackFlatLabel: 'Flat Number',
    trackButton: 'Search Complaint',
    tracking: 'Fetching details...',
    timelineTitle: 'Resolution Timeline',
    addCommentTitle: 'Add Resident Note / Follow-up',
    addCommentPlaceholder: 'Add any new updates or question for the committee...',
    sendComment: 'Post Comment',
    confirmResolution: 'Was this issue resolved to your satisfaction?',
    btnYesResolved: 'Yes, Issue Resolved',
    btnNotResolved: 'No, Reopen Issue',
    reopenedAlert: 'Complaint has been reopened. The committee has been notified.',
    resolvedThankYou: 'Thank you for confirming resolution!',

    // Common
    loading: 'Loading...',
    errorOccurred: 'An error occurred. Please try again.',
  },
  hi: {
    appName: 'सोसाइटी पल्स',
    tagline: 'हाउसिंग सोसाइटियों के लिए एआई शिकायत निवारण',
    subline: 'शिकायत दर्ज करें, प्राथमिकता तय करें, समाधान पाएं',
    hindiSubline: 'शिकायत दर्ज करें, समाधान पाएं',
    navReport: 'शिकायत दर्ज करें',
    navTrack: 'स्थिति ट्रैक करें',
    navDashboard: 'डैशबोर्ड',
    navLogin: 'कमेटी लॉगिन',
    navLogout: 'लॉगआउट',
    navAdmin: 'सेटिंग्स',

    // Hero
    heroTitle: 'सोसायटी की शिकायतें एक जगह दर्ज और ट्रैक करें।',
    heroDescription:
      'निवासी अंग्रेजी, हिंदी या हिंग्लिश में बोलकर, फोटो या लिखकर शिकायत दर्ज करें। स्वचालित ट्राइएज श्रेणी तय करता है, डुप्लीकेट जांचता है और कमेटी को दैनिक सारांश देता है।',
    heroReportCta: 'शिकायत दर्ज करें',
    heroSecondaryCta: 'देखें ट्राइएज कैसे काम करता है',
    heroTrackCta: 'शिकायत ट्रैक करें',
    heroDashboardCta: 'कमेटी डैशबोर्ड',

    // How it works
    howItWorksTitle: 'सोसाइटी पल्स कैसे काम करता है',
    howItWorksSubtitle: 'शिकायत दर्ज करने से समाधान तक तीन सरल चरण।',
    howStep1Title: '1. रिपोर्ट करें',
    howStep1Desc: 'हिंदी/हिंग्लिश में बोलें, टाइप करें या फोटो जोड़ें। कोई ऐप डाउनलोड नहीं चाहिए।',
    howStep2Title: '2. एआई ट्राइएज',
    howStep2Desc: 'स्वचालित ट्राइएज प्राथमिकता तय करता है, डुप्लीकेट जांचता है और सुरक्षा शब्द पकड़ता है। एआई अनुपलब्ध होने पर नियम-आधारित प्रणाली काम करती है।',
    howStep3Title: '3. कमेटी समाधान करती है',
    howStep3Desc: 'कमेटी सदस्य दैनिक सारांश से काम बांटते हैं और आपको ट्रैकिंग लिंक पर अपडेट मिलता है।',

    // Demo & empty states
    demoDataBadge: 'डेमो डेटा',
    mixedDemoDataBadge: 'डेमो डेटा शामिल है',
    noOpenIssuesTitle: 'कोई खुली शिकायत नहीं। सब ठीक है',
    noOpenIssuesDesc: 'इस समय कोई लंबित शिकायत नहीं है।',

    // Privacy & Trust
    trustBadge: 'निवासी गोपनीयता और नियंत्रण',
    trustTitle: 'सोसायटी के भरोसे और गोपनीयता के लिए निर्मित',
    trustSubtitle: 'निवासी विवरणों की सुरक्षा और कमेटी सदस्यों के लिए पूरा नियंत्रण।',
    trustItem1Title: 'भूमिका-आधारित पहुँच नियंत्रण',
    trustItem1Desc: 'एडमिन, कमेटी सदस्य और डेमो समीक्षक के अलग-अलग अधिकार हैं। बिना लॉगिन के निजी विवरण नहीं दिखते।',
    trustItem2Title: 'फ़ोन नंबर छिपे रहते हैं',
    trustItem2Desc: 'निवासियों के फ़ोन नंबर सार्वजनिक पृष्ठों पर नहीं दिखाए जाते और डेमो मोड में मास्क रहते हैं।',
    trustItem3Title: 'एक क्लिक में मानव संशोधन',
    trustItem3Desc: 'एआई के हर निर्णय को एक क्लिक में बदला जा सकता है। अंतिम निर्णय हमेशा कमेटी का होता है।',
    trustItem4Title: 'नियम-आधारित बैकअप',
    trustItem4Desc: 'बाहरी एआई सेवा अनुपलब्ध होने पर भी अंतर्निहित नियम प्रणाली शिकायतें दर्ज और वर्गीकृत करती है।',

    // Final CTA (Resident)
    finalCtaTitle: 'क्या आपकी बिल्डिंग या विंग में कोई समस्या है?',
    finalCtaDesc: 'बिना ऐप डाउनलोड किए अंग्रेजी, हिंदी या हिंग्लिश में शिकायत दर्ज करें और अपनी आईडी से अपडेट ट्रैक करें।',

    // Separate Committee section
    forCommitteesBadge: 'कमेटी सदस्यों के लिए',
    forCommitteesTitle: 'व्हाट्सएप ग्रुप स्क्रॉल किए बिना सोसायटी संभालें',
    forCommitteesDesc: 'दैनिक सारांश देखने, तकनीशियन नियुक्त करने और रिपोर्ट निकालने के लिए लॉगिन करें। समीक्षक डेमो डेटा के साथ डैशबोर्ड देख सकते हैं।',
    tryAsCommittee: 'कमेटी सदस्य के रूप में देखें',
    enteringDemo: 'डेमो खुल रहा है...',
    committeeLoginCta: 'कमेटी लॉगिन',

    // Footer
    footerTagline: 'हाउसिंग सोसायटी के लिए बहुभाषी शिकायत ट्राइएज और ट्रैकिंग प्लेटफॉर्म।',
    footerStatus: 'ट्राइएज सेवा सक्रिय है',
    footerQuickActions: 'त्वरित लिंक',
    footerHelplineTitle: 'सोसायटी हेल्पलाइन',
    footerPrivacyTitle: 'निवासी गोपनीयता',
    footerPrivacyDesc: 'शिकायतें केवल अधिकृत कमेटी सदस्यों और नियुक्त तकनीशियनों को ही दिखती हैं। सार्वजनिक रूप से केवल कुल आंकड़े दिखते हैं।',
    footerBottomNote: 'स्वयंसेवी प्रबंध समितियों के लिए निर्मित।',

    // Categories
    categoriesTitle: 'समस्या श्रेणियां',
    catWater: 'पानी की आपूर्ति',
    catLift: 'लिफ्ट / एलिवेटर',
    catParking: 'पार्किंग और गाड़ियां',
    catNoise: 'शोर और अशांति',
    catCleaning: 'साफ-सफाई और कचरा',
    catElectrical: 'बिजली और लाइट',
    catSecurity: 'सुरक्षा और गार्ड',
    catOther: 'सामान्य रखरखाव',

    // Stats
    statOpen: 'सक्रिय शिकायतें',
    statResolved: 'इस महीने हल हुईं',
    statAvgTime: 'औसत समाधान समय',
    statSatisfaction: 'निवासी संतुष्टि',

    // Wizard
    wizardStep1: '1. क्या समस्या है?',
    wizardStep2: '2. स्थान और विवरण',
    wizardStep3: '3. समीक्षा और सबमिट',
    textPlaceholder: 'जैसे: तीसरी मंजिल पर लाइट में स्पार्किंग हो रही है, या "लिफ्ट बी सुबह से बंद है"...',
    holdToRecord: 'बोलने के लिए दबाकर रखें',
    recording: 'सुन रहे हैं... समाप्त करने के लिए छोड़ें',
    speechNotSupported: 'इस ब्राउज़र पर वॉइस समर्थित नहीं है, कृपया लिखकर शिकायत दर्ज करें।',
    languageToggleLabel: 'बोलने की भाषा:',
    photoUploadTitle: 'फोटो संलग्न करें (वैकल्पिक)',
    photoUploadHint: 'अपलोड करने के लिए क्लिक करें (अधिकतम 1MB, स्वतः संपीड़ित)',
    removePhoto: 'फोटो हटाएं',

    // Step 2
    wingLabel: 'विंग',
    flatLabel: 'फ्लैट नंबर',
    commonAreaLabel: 'कॉमन एरिया (यदि फ्लैट के बाहर है)',
    nameLabel: 'आपका नाम',
    namePlaceholder: 'जैसे: राहुल शर्मा',
    phoneLabel: 'फ़ोन नंबर (वैकल्पिक)',
    phonePlaceholder: 'जैसे: 9876543210 (एसएमएस/व्हाट्सएप अपडेट के लिए)',

    // Step 3
    aiPreviewTitle: 'एआई सारांश पूर्वावलोकन',
    aiPreviewDesc: 'हमारे एआई ने आपकी शिकायत का विश्लेषण किया है। सबमिट करने से पहले जांच लें।',
    detectedCategory: 'पहचानी गई श्रेणी',
    urgencyLevel: 'प्राथमिकता स्तर',
    safetyRiskNotice: 'सुरक्षा चेतावनी: इस शिकायत को कमेटी के सामने तुरंत हाइलाइट किया जाएगा।',
    submitButton: 'शिकायत सबमिट करें',
    submitting: 'सबमिट और विश्लेषण हो रहा है...',

    // Success
    complaintSubmitted: 'शिकायत सफलतापूर्वक दर्ज हो गई!',
    yourComplaintId: 'आपकी शिकायत आईडी',
    copyId: 'आईडी कॉपी करें',
    copied: 'कॉपी हो गया!',
    trackNow: 'स्थिति अभी ट्रैक करें',
    submitAnother: 'दूसरी शिकायत दर्ज करें',

    // Track
    trackTitle: 'अपनी शिकायत ट्रैक करें',
    trackSubtitle: 'लाइव प्रगति देखने के लिए अपनी शिकायत आईडी और फ्लैट नंबर दर्ज करें।',
    trackIdLabel: 'शिकायत आईडी',
    trackFlatLabel: 'फ्लैट नंबर',
    trackButton: 'शिकायत खोजें',
    tracking: 'खोज रहे हैं...',
    timelineTitle: 'समाधान टाइमलाइन',
    addCommentTitle: 'फॉलो-अप टिप्पणी जोड़ें',
    addCommentPlaceholder: 'कमेटी के लिए कोई नई जानकारी या प्रश्न जोड़ें...',
    sendComment: 'टिप्पणी भेजें',
    confirmResolution: 'क्या यह समस्या आपकी संतुष्टि के अनुसार हल हो गई है?',
    btnYesResolved: 'हाँ, समस्या हल हो गई',
    btnNotResolved: 'नहीं, दोबारा खोलें',
    reopenedAlert: 'शिकायत दोबारा खोल दी गई है। कमेटी को सूचित कर दिया गया है।',
    resolvedThankYou: 'समाधान की पुष्टि के लिए धन्यवाद!',

    // Common
    loading: 'लोड हो रहा है...',
    errorOccurred: 'एक त्रुटि हुई। कृपया पुन: प्रयास करें।',
  },
};
