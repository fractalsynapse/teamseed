export const contactTopics = { general: 'General inquiry', project: 'Project question', supplier: 'Supplier inquiry', account_access: 'Account access' };
export const inquiryTopics = { ...contactTopics, investor: 'Investor inquiry' };
export type InquiryTopic = keyof typeof inquiryTopics;
export type InquiryInput = { topic: InquiryTopic; name: string; email: string; message?: string };
export type InquiryReceipt = { id: string; receivedAt: string };
