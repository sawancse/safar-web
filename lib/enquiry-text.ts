/** Words of the call-back form (components/EnquiryForm.tsx) in English and Hindi. */
export const HINDI_NEEDS: Record<string, string> = {
  TENT_HOUSE: 'टेंट हाउस', VENUE: 'मैरिज हॉल', DECORATOR: 'सजावट', DRIVER_HIRE: 'गाड़ी या ड्राइवर', PANDIT: 'पंडित जी',
  MAKEUP_ARTIST: 'मेकअप', MEHENDI: 'मेहंदी', COOK: 'हलवाई या कुक', OTHER: 'कुछ और, या पूरी शादी', PHOTOGRAPHER: 'फोटोग्राफर',
  DJ: 'डीजे', SINGER: 'सिंगर या बैंड', CAKE_DESIGNER: 'केक', APPLIANCE_RENTAL: 'चूल्हा, सामान किराए पर',
  STAFF_HIRE: 'काम करने वाले लोग', CARPENTER: 'बढ़ई', INTERIOR_DESIGNER: 'इंटीरियर डिज़ाइनर', STAY: 'होटल या पीजी',
};

export const ENQUIRY_TEXT = {
  en: {
    title: 'Tell us what you need, we’ll call you', intro: 'Our team will help you find the right person and price. It’s free.',
    name: 'Your name', phone: 'Mobile number', email: 'Email', need: 'What do you need?', choose: 'Choose one', city: 'City', cityHint: 'Type any city, town or district', area: 'Area or PIN code',
    date: 'Date', dateHint: '(if you know it)', more: 'Anything else?', moreHint: '(optional)', send: 'Ask for a call back', sending: 'Sending…',
    noName: 'Please enter your name', noPhone: 'Please enter a 10-digit Indian mobile number', noNeed: 'Please choose what you need', badEmail: 'Please enter a valid email, or leave it empty',
    noCity: 'Please enter your city', failed: 'Something went wrong. Please try again.',
    privacy: 'We use your details only to contact you about this request.', privacyLink: 'Privacy',
    thanks: 'Thank you, we have your request', next: (p: string) => `Our team will call or WhatsApp you on ${p}. You don’t pay anything for this.`,
  },
  hi: {
    title: 'अपनी ज़रूरत बताइए, हम कॉल करेंगे', intro: 'हमारी टीम सही वेंडर और दाम ढूँढने में मदद करेगी। इसका कोई पैसा नहीं लगता।',
    name: 'आपका नाम', phone: 'मोबाइल नंबर', email: 'ईमेल', need: 'क्या चाहिए?', choose: 'एक चुनिए', city: 'शहर या ज़िला', cityHint: 'कोई भी शहर, कस्बा या ज़िला लिखिए', area: 'गाँव, मोहल्ला या पिन कोड',
    date: 'तारीख', dateHint: '(अगर पता हो)', more: 'और कुछ बताना है?', moreHint: '(ज़रूरी नहीं)', send: 'कॉल मँगवाइए', sending: 'भेज रहे हैं…',
    noName: 'अपना नाम लिखिए', noPhone: '10 अंकों का मोबाइल नंबर लिखिए', noNeed: 'बताइए कि क्या चाहिए', badEmail: 'सही ईमेल लिखिए, या खाली छोड़ दीजिए',
    noCity: 'अपने शहर या ज़िले का नाम लिखिए', failed: 'भेजने में दिक्कत हुई। थोड़ी देर बाद फिर कोशिश कीजिए।',
    privacy: 'आपकी जानकारी सिर्फ इसी काम के लिए आपसे संपर्क करने में इस्तेमाल होगी।', privacyLink: 'प्राइवेसी',
    thanks: 'धन्यवाद, आपकी ज़रूरत हमें मिल गई', next: (p: string) => `हमारी टीम ${p} पर कॉल या WhatsApp करेगी। इसका कोई पैसा नहीं लगता।`,
  },
};
