/**
 * لون المساحة في خريطة البطاقات: الصبغة من ترتيب المساحة (زاوية ذهبية فتتباعد الصبغات مهما كثرت المساحات)،
 * واللمعان والإشباع من رمزَي السمة --graph-l و--graph-c. اللون وحده لا يدل على المساحة:
 * الاسم في العنوان الصوتي لكل بطاقة وفي التلميح وفي مفتاح الألوان.
 */
const hueOf = (index: number) => (index * 137.508) % 360

export const workspaceFill = (index: number): string => `oklch(var(--graph-l) var(--graph-c) ${hueOf(index).toFixed(1)})`
