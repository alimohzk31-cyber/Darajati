export const openExperiencePanel=(section:string,entry?:string)=>window.dispatchEvent(new CustomEvent('darajati-experience-panel',{detail:entry?{section,entry}:section}));
