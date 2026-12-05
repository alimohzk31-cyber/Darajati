export const openExperiencePanel=(section:string)=>window.dispatchEvent(new CustomEvent('darajati-experience-panel',{detail:section}));
