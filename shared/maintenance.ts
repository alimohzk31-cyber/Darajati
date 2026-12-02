export const MAINTENANCE_SERVICES = ['الصيانة العامة','تصليح المحركات','الصيانة الكهربائية','تبديل الزيوت والفلاتر','صيانة الدراجات الكهربائية','صيانة الدراجات الهوائية','تصليح الإطارات والفرامل','خدمات الصيانة الأخرى'] as const;
export interface ServiceDetails { service_type: string; workshop_address: string; working_hours: string; }
export const isMaintenance = (category: {slug?:string;category_slug?:string}|null|undefined) => (category?.slug || category?.category_slug) === 'maintenance';
export function cleanServiceDetails(value: unknown): ServiceDetails {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('يرجى إدخال بيانات خدمة الصيانة.');
  const item=value as Record<string,unknown>;
  if (typeof item.service_type !== 'string' || !MAINTENANCE_SERVICES.includes(item.service_type as typeof MAINTENANCE_SERVICES[number])) throw new Error('اختر نوع خدمة صيانة صالحاً.');
  if (typeof item.workshop_address !== 'string' || item.workshop_address.trim().length < 3 || item.workshop_address.trim().length > 240) throw new Error('عنوان الورشة مطلوب، من 3 إلى 240 حرفاً.');
  if (item.working_hours !== undefined && (typeof item.working_hours !== 'string' || item.working_hours.trim().length > 160)) throw new Error('أوقات العمل يجب ألا تتجاوز 160 حرفاً.');
  return {service_type:item.service_type,workshop_address:item.workshop_address.trim(),working_hours:String(item.working_hours||'').trim()};
}
export const serviceSearchText = (value?: ServiceDetails|null) => value ? `${value.service_type} ${value.workshop_address} ${value.working_hours}` : '';
