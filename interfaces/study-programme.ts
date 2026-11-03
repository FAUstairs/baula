import { ModuleHandbook } from "./module-handbook";

export interface StudyProgramme {
    spId: string;
    poVersion: number;
    desc: string;
    faculty: string;
    name: string;
    date: string;
    studyMode?: string[];
    enrollmentType?: string[];
    subjectType?: string[];
    teachingSubject?: string[];
    certificateTitle?: string[];
    mhbs?: ModuleHandbook[];
}

export interface StudyProgrammeChangelog {
    oldProgramId: string;
    newProgramId: string;
}