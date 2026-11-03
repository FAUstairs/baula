import { NextFunction, Request, Response } from "express";
import { prisma } from "../../../database/prisma";
import validator from "validator";
import { BadRequestError, NotFoundError } from "../../../shared/error";
import { addAllPriorModules, addExtractedModules, addModuleCourses, findAndBuildModuleHandbookByIdAndVersion } from "../../../shared/helpers/module-helpers";
import { Module } from "../../../../../../interfaces/module";
import { UserServer } from "@interfaces/user";
import { ModuleGroup } from "@interfaces/module-group";
import { ModuleHandbook } from "@interfaces/module-handbook";
import {
  getModulesForModuleAccount,
  getModuleAccountsForStudyProgramme,
  getModuleAccountsForParent,
  getModuleAccountsForModule,
  getCoordinatorForModule,
  queryHeo
} from "../../../heo/heo-client";

export async function getMhbByIdAndVersion(req: Request, res: Response, next: NextFunction) {
    const mhbId = String(req.params.id);
    console.log("qqqqqqqqqqqqqqqqqqqqqq")
    console.log(mhbId)
    console.log("qqqqqqqqqqqqqqqqqqqqqq")

    const mhbIri = `<${mhbId}>`;


    const result = await getModuleAccountsForStudyProgramme(mhbIri);

    const modHandb = new ModuleHandbook(
        "LA_GS_MS_EWS",
        1,
        "EWS",
        mhbId,
        "ab Wintersemester 2022/23",
        [1],
    );

    let moduleGroupArr = [];
    for (const binding of result.results.bindings) {


        const mIri = `<${binding.m.value}>`;
        const resultModule = await getModulesForModuleAccount(mIri);
        let moduleArr = [];
        for (const bindingModule of resultModule.results.bindings) {
        let module = new Module(
            bindingModule.module.value,
            1,
            bindingModule.moduleName.value,
            bindingModule.moduleName.value,
            bindingModule.moduleDescription?.value || "",
            "",
            "",
            'keine',
            6,
            bindingModule.offeringFrequency?.value || '',
            bindingModule.recommendedStudyTerm?.value || '',
            bindingModule.moduleDuration?.value || '',
            '',
            null,
            [],
            null,
            "",
            "",
            'LA_Praktika'
        )
        module.addParentMgId(binding.m.value);
        moduleArr.push(module);
        }

        let moduleGroup = new ModuleGroup(
        "EWS_I",
        1,
        "EWS I",
        binding.moduleAccountName.value,
        binding.moduleAccountName.value,
        Number(binding.contributeModuleAccountECTS.value),
        Number(binding.contributeModuleAccountECTS.value),
        0,
        undefined,
        -99,
        )
        moduleGroup.addModules(moduleArr);
        moduleGroupArr.push(moduleGroup);
    }

    modHandb.addModuleGroups(moduleGroupArr);

    // const ewsI = new ModuleGroup(
    //   "EWS_I",
    //   1,
    //   "EWS I",
    //   "Erziehungswissenschaftliches Studium I",
    //   "Der erste Bereich des erziehungswissenschaftlichen Studiums umfasst die Allgemeine Pädagogik, Schulpädagogik und Psychologie.",
    //   35,
    //   35,
    //   0,
    //   undefined,
    //   -99,
    // );

    // const ewsIiGsms = new ModuleGroup(
    //   "EWS_II_GSMS",
    //   1,
    //   "EWS II für GS und MS",
    //   "Erziehungswissenschaftliches Studium II für Grund- und Mittelschullehramt",
    //   "Der zweite Bereich des erziehungswissenschaftlichen Studiums umfasst Gesellschaftswissenschaften und Theologie beziehungsweise Philosophie.",
    //   8,
    //   8,
    //   0,
    //   undefined,
    //   -99,
    // );

    // const praktika = new ModuleGroup(
    //   "LA_Praktika",
    //   1,
    //   "Praktika",
    //   "Praktika",
    //   "In dieser Modulgruppe sind die Praktika enthalten.",
    //   11,
    //   16,
    //   0,
    //   undefined,
    //   -99,
    // );

    // modHandb.addModuleGroups([
    //   ewsI,
    //   ewsIiGsms,
    //   praktika,
    // ]);

    console.log(modHandb);

    res.status(200).json(modHandb);
    }

export async function getMhbByStudyProgramme(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    const studyProgrammeIri = String(req.query.iri ?? '');
    try {
        const parsedIri = new URL(studyProgrammeIri);
        if (!['http:', 'https:'].includes(parsedIri.protocol)) {
            return next(new BadRequestError());
        }

        const result = await getModuleAccountsForStudyProgramme(
            `<${parsedIri.toString()}>`,
        );
        const moduleGroups: ModuleGroup[] = [];
        for (const binding of result.results.bindings) {
            const moduleGroup = await buildModuleAccountGroup(
                binding,
                new Set<string>(),
            );
            if (moduleGroup) {
                moduleGroups.push(moduleGroup);
            }

        }

        const moduleHandbook = new ModuleHandbook(
            parsedIri.toString(),
            1,
            parsedIri.toString(),
            'HEO',
            '',
            [1],
        );
        moduleHandbook.addModuleGroups(moduleGroups);
        return res.status(200).json(moduleHandbook);
    } catch (error) {
        return next(error);
    }

    async function buildModuleAccountGroup(
        binding: Record<string, { type: string; value: string }>,
        visited: Set<string>,
    ): Promise<ModuleGroup | undefined> {
        const moduleAccountIri = binding.m?.value;
        const moduleAccountName = binding?.moduleAccountName?.value;
        if (!moduleAccountIri || !moduleAccountName || visited.has(moduleAccountIri)) {
            return undefined;
        }

        const nextVisited = new Set(visited);
        nextVisited.add(moduleAccountIri);

        const modulesResult = await getModulesForModuleAccount(
            `<${moduleAccountIri}>`,
        );
        const modules = await Promise.all(modulesResult.results.bindings
            .filter((moduleBinding) => moduleBinding.moduleName?.value)
            .map(async (moduleBinding) => {
                const moduleName = moduleBinding.moduleName.value;
                let coordinator = null;
                const coordinatorResult = await getCoordinatorForModule(
                    `<${moduleBinding.module.value}>`,
                );
                const coordinatorBinding = coordinatorResult.results.bindings[0];
                const coordinatorFirstName = coordinatorBinding?.firstName?.value;
                const coordinatorLastName = coordinatorBinding?.lastName?.value;
                const coordinatorTitle = coordinatorBinding?.title?.value;
                if (
                    coordinatorBinding?.coordinator?.value &&
                    coordinatorFirstName &&
                    coordinatorLastName
                ) {
                    coordinator = {
                        pId: coordinatorBinding.coordinator.value,
                        title: coordinatorTitle || null,
                        firstname: coordinatorFirstName || '',
                        lastname: coordinatorLastName || '',
                        email: '',
                        tel: null,
                        office: null,
                    };
                }
                const module = new Module(
                    moduleBinding.module.value,
                    1,
                    moduleName,
                    moduleName,
                    moduleBinding.moduleDescription?.value || '',
                    '',
                    '',
                    'keinö',
                    0,
                    moduleBinding.offeringFrequency?.value || '',
                    moduleBinding.recommendedStudyTerm?.value || '',
                    moduleBinding.moduleDuration?.value || '',
                    '',
                    coordinator,
                    [],
                    null,
                    '',
                    '',
                    '',
                );
                module.addParentMgId(moduleAccountIri);
                return module;
            }));

        const children: ModuleGroup[] = [];
        const childResult = await getModuleAccountsForParent(`<${moduleAccountIri}>`);
        for (const childBinding of childResult.results.bindings) {
            const child = await buildModuleAccountGroup(
                childBinding,
                nextVisited,
            );
            if (child) {
                children.push(child);
            }
        }

        const moduleGroup = new ModuleGroup(
            moduleAccountIri,
            1,
            moduleAccountName,
            moduleAccountName,
            moduleAccountName,
            Number(binding?.contributeModuleAccountECTS?.value ?? 0),
            Number(binding?.contributeModuleAccountECTS?.value ?? 0),
            0,
            undefined,
            -99,
        );
        if (modules.length > 0) {
            moduleGroup.addModules(modules);
        }
        if (children.length > 0) {
            moduleGroup.addChildren(children);
        }
        moduleGroup.isModuleAccount = true;
        return moduleGroup;
    }
}

export async function getModuleAccountsByModule(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    const moduleIri = String(req.query.iri ?? '');
    try {
        const parsedIri = new URL(moduleIri);
        if (!['http:', 'https:'].includes(parsedIri.protocol)) {
            return next(new BadRequestError());
        }

        const result = await getModuleAccountsForModule(`<${parsedIri.toString()}>`);
        return res.status(200).json(
            result.results.bindings
                .filter((binding) => binding.moduleAccountName?.value)
                .map((binding) => ({
                    iri: binding.moduleAccount?.value,
                    name: binding.moduleAccountName.value,
                })),
        );
    } catch (error) {
        return next(error);
    }

}

export async function getCoordinatorByModule(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    const moduleIri = String(req.query.iri ?? '');
    try {
        const parsedIri = new URL(moduleIri);
        if (!['http:', 'https:'].includes(parsedIri.protocol)) {
            return next(new BadRequestError());
        }
        const result = await getCoordinatorForModule(`<${parsedIri.toString()}>`);
        const binding = result.results.bindings[0];
        const firstname = binding?.firstName?.value;
        const lastname = binding?.lastName?.value;
        return res.status(200).json(
            binding && firstname && lastname
                ? {
                      pId: binding.coordinator?.value,
                      firstname,
                      lastname,
                  }
                : null,
        );
    } catch (error) {
        return next(error);
    }
}

export async function getMhbByIdAndVersionX(req: Request, res: Response, next: NextFunction) {
    const mhbId = validator.isAlphanumeric(String(req.params.id), undefined, { ignore: '_-' }) ? String(req.params.id) : undefined;
    const version = validator.isInt(String(req.params.version))
        ? parseInt(String(req.params.version))
        : undefined;
    const user = req.user as UserServer
    if (mhbId && version && user) {
        const mhb = await findAndBuildModuleHandbookByIdAndVersion(mhbId, version, user.completedModules);
        if (mhb) {
        console.log("yyyyyyyyyyyyyyyyyyyyyyyyyy")
        console.log(mhb.mgs[2].modules)
        console.log("yyyyyyyyyyyyyyyyyyyyyyyyyy")
        res.status(200).json(mhb);
        } else {
        next(new NotFoundError("The requested module handbook could not be found with this id and version."));
        }
    } else {
        next(new BadRequestError())
    }
}

export async function getUpToDateMhb(req: Request, res: Response, next: NextFunction) {
const mhbId = validator.isAlphanumeric(String(req.params.id), undefined, { ignore: '_-' }) ? String(req.params.id) : undefined;
const user = req.user as UserServer;

if(mhbId && user && user.sps && user.sps.length > 0) {
    const currentMhbVersion = await prisma.sp2Mhb.findFirst({
    select: {
        mhbId: true,
        version: true
    },
    where: {
        mhbId: mhbId,
        spId: user.sps.filter(sp => sp.status == 'Immatrikuliert')[0].spId
    }, 
    orderBy: {
        version: 'desc'
    },
    })
    if(currentMhbVersion) {
    const mhb = await findAndBuildModuleHandbookByIdAndVersion(currentMhbVersion.mhbId, currentMhbVersion.version, user.completedModules);
    if (mhb) {
        res.status(200).json(mhb);
    } else {
        next(new NotFoundError("The requested module handbook could not be found with this id and version."));
    }
    } else {
    next(new NotFoundError("No module handbook could be found with the given id."));
    }
} else {
    next(new BadRequestError())
}
}

// all module group ids ever assigned (via Mod2Mg) to any version of a module with this
// acronym, across all module handbook versions - used by the module group wizard to also
// suggest groups a module was assigned to in an older MHB, as long as that group still
// exists in the current MHB (filtered client-side against the current mg tree)
export async function getModuleGroupIdsForAcronym(
req: Request,
res: Response,
next: NextFunction
) {
const acronym = validator.isAlphanumeric(String(req.params.acronym), 'de-DE', { ignore: '-. ' }) ? String(req.params.acronym) : undefined;

if (!acronym) {
    return next(new BadRequestError());
}

const links = await prisma.mod2Mg.findMany({
    where: { mod: { acronym } },
    select: { mgId: true },
    distinct: ['mgId'],
});

res.status(200).json(links.map((link) => link.mgId));
}

export async function getModByAcronymAndVersion(
req: Request,
res: Response,
next: NextFunction
) {
const acronym = validator.isAlphanumeric(String(req.params.acronym), 'de-DE', { ignore: '-.' }) ? String(req.params.acronym) : undefined;
const version = validator.isInt(String(req.params.version))
    ? parseInt(String(req.params.version))
    : undefined;

let select = {
    mId: true,
    version: true,
    acronym: true,
    name: true,
    content: true,
    skills: true,
    addInfo: true,
    priorKnowledge: true,
    ects: true,
    term: true,
    recTerm: true,
    duration: true,
    chair: true,
    respPerson: true,
    prevModules: true,
    exams: true,
    offerBegin: true,
    offerEnd: true,
    workload: true,
}


if (acronym) {
    let module;
    if (version) {
    module = await prisma.module.findFirst({
        select,
        where: {
        version,
        acronym,
        }
    })
    } else {
    module = await prisma.module.findFirst({
        select,
        where: {
        acronym
        }
    })
    }

    let modules: Module[] = [];
    if (module) {
    modules.push(
        new Module(
        module.mId,
        module.version,
        module.acronym,
        module.name,
        module.content,
        module.skills,
        module.addInfo,
        module.priorKnowledge,
        module.ects,
        module.term,
        module.recTerm,
        module.duration,
        module.chair,
        module.respPerson,
        module.exams,
        module.prevModules,
        module.offerBegin,
        module.offerEnd,
        module.workload
        )
    );
    await addModuleCourses(modules);
    await addExtractedModules(modules);
    await addAllPriorModules(modules);
    res.status(200).json(modules[0]);
    } else {
    next(new NotFoundError(
        "The requested module could not be found with this acronym and version."
    ));
    }

} else {
    next(new BadRequestError());
}
}

export async function getModules(req: Request, res: Response, next: NextFunction) {
prisma.module
    .findMany({
    include: {
        mCourses: {
        include: {
            mCourse: {
            select: {
                mcId: true,
                name: true,
                type: true,
            }
            }
        }
        }
    }
    })
    .then((mod) => {
    if (mod.length !== 0) {
        const result = mod.map(module => {
        return {
            ...module,
            mCourses: module.mCourses.map(mCourse => mCourse.mCourse)
        }
        })
        res.status(200).json(result);
    } else {
        next(new NotFoundError(
        "No modules could be found."
        ));
    }
    })
    .catch(() => {
    next(new BadRequestError());
    });
}