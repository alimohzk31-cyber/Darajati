import React from 'react';
import {MAINTENANCE_SERVICES,type ServiceDetails} from '../../shared/maintenance';
export const emptyServiceDetails:ServiceDetails={service_type:MAINTENANCE_SERVICES[0],workshop_address:'',working_hours:''};
export function ServiceFields({value,onChange}:{value?:ServiceDetails|null;onChange:(value:ServiceDetails)=>void}){
 const data=value||emptyServiceDetails;
 return <fieldset className="service-fields"><legend>بيانات خدمة الصيانة</legend><label>نوع خدمة الصيانة<select aria-label="نوع خدمة الصيانة" value={data.service_type} onChange={e=>onChange({...data,service_type:e.target.value})}>{MAINTENANCE_SERVICES.map(type=><option key={type}>{type}</option>)}</select></label><label>عنوان الورشة<input aria-label="عنوان الورشة" required minLength={3} maxLength={240} value={data.workshop_address} onChange={e=>onChange({...data,workshop_address:e.target.value})}/></label><label>أوقات العمل (اختياري)<input aria-label="أوقات العمل" maxLength={160} placeholder="مثال: السبت إلى الخميس، 9 صباحاً – 6 مساءً" value={data.working_hours} onChange={e=>onChange({...data,working_hours:e.target.value})}/></label></fieldset>;
}
