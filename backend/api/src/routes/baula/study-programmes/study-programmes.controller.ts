import { NextFunction, Request, Response } from "express";
import {
  Sp2Mhb,
  StudyProgramme as PrismaStudyProgramme,
} from "@prisma/client";
import { prisma } from "../../../database/prisma";
import validator from "validator";
import { BadRequestError, NotFoundError } from "../../../shared/error";
import { ModuleHandbook } from "../../../../../../interfaces/module-handbook";
import { StudyProgramme } from "@interfaces/study-programme";
import {queryHeo} from "../../../heo/heo-client";

export async function getStudyProgrammes(
  req: Request,
  res: Response,
  next: NextFunction,
) {
    const query = `
        PREFIX heo: <https://mathhub.info/heo#>

        SELECT
            ?programTitle ?programCampoKey ?x
            ?studyMode ?enrollmentType ?subjectType ?teachingSubjectName
            ?certificateTitle ?regulationCode
        WHERE {
            ?x a heo:CourseOfStudy ;
                heo:programTitle ?programTitle ;
                heo:programCampoKey ?programCampoKey .
            OPTIONAL { ?x heo:studyMode ?studyMode . }
            OPTIONAL { ?x heo:enrollmentType ?enrollmentType . }
            OPTIONAL { ?x heo:subjectType ?subjectType . }
            OPTIONAL {
                ?x heo:teachesSubject ?teachingSubject .
                ?teachingSubject heo:subjectName ?teachingSubjectName .
            }
            OPTIONAL {
                ?x heo:credentialForProgram ?credential .
                ?credential heo:certificateTitle ?certificateTitle .
            }
            OPTIONAL {
                ?examRegulation heo:definesProgram ?x ;
                    heo:regulationCode ?regulationCode .
            }
        }
        ORDER BY ?programTitle
    `;

    const result = await queryHeo(query);
    const programmes = new Map<string, StudyProgramme>();
    const poVersions = new Map<string, number>();

    for (const binding of result.results.bindings) {
        const regulationCode = binding.regulationCode?.value ?? "Keine Prüfungsordnungsversion verfügbar";
        const programmeName = normalizeStudyProgrammeName(
            binding.programTitle.value,
            regulationCode,
        );
        const programmeKey = `${programmeName}|${regulationCode}`;
        const poVersion = poVersions.get(programmeName) ?? 1;
        const existingProgramme = programmes.get(programmeKey);
        const programme = existingProgramme ?? {
            // Keep the HEO resource identifier so the module catalogue can
            // resolve the ModuleAccounts for the selected programme.
            spId: binding.x.value,
            poVersion,
            name: programmeName,
            desc: regulationCode,
            faculty: "Test Faculty",
            date: "01.01.2024",
            studyMode: [],
            enrollmentType: [],
            subjectType: [],
            teachingSubject: [],
            certificateTitle: [],
            mhbs: [],
        };

        addBindingValue(programme.studyMode, binding.studyMode?.value);
        addBindingValue(programme.enrollmentType, binding.enrollmentType?.value);
        addBindingValue(programme.subjectType, binding.subjectType?.value);
        addBindingValue(programme.teachingSubject, binding.teachingSubjectName?.value);
        addBindingValue(programme.certificateTitle, binding.certificateTitle?.value);
        programmes.set(programmeKey, programme);
        if (!existingProgramme) {
            poVersions.set(programmeName, poVersion + 1);
        }
    }

    res.status(200).json([...programmes.values()]);
    console.log("--------------------");
}

function normalizeStudyProgrammeName(
    name: string,
    regulationCode: string,
): string {
    const escapedRegulationCode = regulationCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return name
        .replace(
            new RegExp(`\\(\\s*${escapedRegulationCode}\\s*,\\s*`, 'gi'),
            '(',
        )
        .replace(
            new RegExp(`,\\s*${escapedRegulationCode}\\s*,\\s*`, 'gi'),
            ', ',
        )
        .replace(
            new RegExp(`,\\s*${escapedRegulationCode}(?=\\s*,|\\s*\\))\\s*`, 'gi'),
            '',
        )
        .replace(/\(\s*PO(?:\s*\d+)?\s*,\s*/gi, '(')
        .replace(/,\s*PO(?:\s*\d+)?\s*,\s*/gi, ', ')
        .replace(/,\s*PO(?:\s*\d+)?(?=\s*,|\s*\))\s*/gi, '')
        .replace(new RegExp(`\\(?\\s*${escapedRegulationCode}\\s*\\)?`, 'gi'), '')
        .replace(/\(?\s*PO(?:\s*\d+)?\s*\)?/gi, '')
        .replace(/\(\s*,\s*/g, '(')
        .replace(/\s{2,}/g, ' ')
        .replace(/\s*([,;:/-])\s*/g, '$1 ')
        .replace(/^[\s,;:/-]+|[\s,;:/-]+$/g, '')
        .trim();
}

function addBindingValue(values: string[] | undefined, value: string | undefined): void {
    if (values && value && !values.includes(value)) {
        values.push(value);
    }
}

export async function getStudyProgrammes_bk(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const allSps = await prisma.studyProgramme.findMany({
      include: {
        mhbs: true,
      },
    });
    const clientSps: StudyProgramme[] = [];
    if (allSps.length === 0) {
      next(new NotFoundError("Es konnten Studiengänge gefunden werden."));
    }
    console.log("-------------------");  
    for (let sp of allSps) {
      console.log(sp);  
      const cEntry = await transformStudyprogramme(sp, sp.mhbs);
      clientSps.push(cEntry);
    }
    console.log("-------------------"); 
    res.status(200).json(clientSps);
  } catch (error) {
    console.error(error);
    next(new BadRequestError());
  }
}

export async function getStudyProgramme(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const spId = validator.isAlphanumeric(String(req.params.id), undefined, {
    ignore: "-",
  })
    ? String(req.params.id)
    : undefined;
  const poVersion = validator.isInt(String(req.params.version))
    ? Number(String(req.params.version))
    : undefined;

  if (spId && poVersion) {
    try {
      const sp = await prisma.studyProgramme.findUnique({
        where: {
          spId_poVersion: {
            spId,
            poVersion,
          },
        },
        include: {
          mhbs: true,
        },
      });
      if (!sp) {
        next(new NotFoundError("Es konnte kein Studiengang gefunden werden."));
      } else {
        const clientSp = await transformStudyprogramme(sp, sp.mhbs);
        res.status(200).json(clientSp);
      }
    } catch (error) {
      console.error(error);
      next(new BadRequestError());
    }
  } else {
    next(new BadRequestError("Keine validen Daten übergeben."));
  }
}

async function transformStudyprogramme(
  sp: PrismaStudyProgramme,
  sp2mhbs: Sp2Mhb[],
): Promise<StudyProgramme> {
  let mhbs: ModuleHandbook[] = [];
  for (let mhb of sp2mhbs) {
    const versions = sp2mhbs
      .filter((el) => el.mhbId == mhb.mhbId)
      .map((el) => el.version)
    const foundMhb = await prisma.mhb.findUnique({
      where: {
        mhbId_version: {
          mhbId: mhb.mhbId,
          version: mhb.version,
        },
      },
    });
    if (!foundMhb) {
      continue;
    }
    const { mhbId, version, name, desc, semester } = foundMhb;
    mhbs.push(new ModuleHandbook(mhbId, version, name, desc, semester, versions));
  }
  return new Promise<StudyProgramme>((resolve, reject) => {
    resolve({
      ...sp,
      mhbs,
    });
  });
}

export async function getStudyModes(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = `
      PREFIX heo: <https://mathhub.info/heo#>

      SELECT DISTINCT ?studyMode
      WHERE {
        ?studyProgramme heo:studyMode ?studyMode .
      }
      ORDER BY ?studyMode
    `;

    const result = await queryHeo(query);

    const studyModes = result.results.bindings
      .map((binding) => binding.studyMode?.value)
      .filter((value): value is string => Boolean(value));

    res.status(200).json(studyModes);
  } catch (error) {
    console.error('Fehler beim Laden der Studienformen:', error);
    next(error);
  }
}

export async function getEnrollmentTypes(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = `
      PREFIX heo: <https://mathhub.info/heo#>

      SELECT DISTINCT ?enrollmentType
      WHERE {
        ?studyProgramme heo:enrollmentType ?enrollmentType .
      }
      ORDER BY ?enrollmentType
    `;

    const result = await queryHeo(query);

    const enrollmentTypes = result.results.bindings
      .map((binding) => binding.enrollmentType?.value)
      .filter((value): value is string => Boolean(value));

    res.status(200).json(enrollmentTypes);
  } catch (error) {
    console.error('Fehler beim Laden der Einschreibearten:', error);
    next(error);
  }
}

export async function getSubjectTypes(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = `
      PREFIX heo: <https://mathhub.info/heo#>

      SELECT DISTINCT ?subjectType
      WHERE {
        ?studyProgramme heo:subjectType ?subjectType .
      }
      ORDER BY ?subjectType
    `;

    const result = await queryHeo(query);

    const subjectTypes = result.results.bindings
      .map((binding) => binding.subjectType?.value)
      .filter((value): value is string => Boolean(value));

    res.status(200).json(subjectTypes);
  } catch (error) {
    console.error('Fehler beim Laden der Facharten:', error);
    next(error);
  }
}

export async function getTeachingSubjects(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = `
      PREFIX heo: <https://mathhub.info/heo#>

      SELECT DISTINCT ?subjectName
      WHERE {
        ?studyProgramme heo:teachesSubject ?subject .
        ?subject heo:subjectName ?subjectName .
      }
      ORDER BY ?subjectName
    `;

    const result = await queryHeo(query);

    const teachingSubjects = result.results.bindings
      .map((binding) => binding.subjectName?.value)
      .filter((value): value is string => Boolean(value));

    res.status(200).json(teachingSubjects);
  } catch (error) {
    console.error('Fehler beim Laden der Unterrichtsfächer:', error);
    next(error);
  }
}

export async function getCertificateTitles(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const query = `
      PREFIX heo: <https://mathhub.info/heo#>

      SELECT DISTINCT ?certificateTitle
      WHERE {
        ?studyProgramme heo:credentialForProgram ?credential .
        ?credential heo:certificateTitle ?certificateTitle .
      }
      ORDER BY ?certificateTitle
    `;

    const result = await queryHeo(query);

    const certificateTitles = result.results.bindings
      .map((binding) => binding.certificateTitle?.value)
      .filter((value): value is string => Boolean(value));

    res.status(200).json(certificateTitles);
  } catch (error) {
    console.error('Fehler beim Laden der Abschlüsse:', error);
    next(error);
  }
}