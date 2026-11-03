const HEO_ENDPOINT = "https://mathhub.info/api/backend/query";
const HEO_PREFIX = "PREFIX heo: <https://mathhub.info/heo#>";

type SparqlBinding = Record<string, { type: string; value: string }>;

type SparqlSelectResult = {
  results: {
    bindings: SparqlBinding[];
  };
};

export async function queryHeo(query: string): Promise<SparqlSelectResult> {
  const response = await fetch(HEO_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/sparql-results+json",
    },
    body: new URLSearchParams({ query }),
  });

  if (!response.ok) {
    throw new Error(`SPARQL query failed: ${response.status}`);
  }

  return response.json() as Promise<SparqlSelectResult>;
}

export function getModuleAccountsForStudyProgramme(mhbIri: string) {
  const query = `
    ${HEO_PREFIX}

    SELECT DISTINCT
        ?moduleAccountName ?contributeModuleAccountECTS ?m
    WHERE {
        ?y a heo:ExamRegulation ;
            heo:definesProgram ${mhbIri} .
        ?m heo:moduleAccountDefinedBy ?y ;
            heo:moduleAccountName ?moduleAccountName .
        OPTIONAL {
            ?m heo:contributeModuleAccountECTS ?contributeModuleAccountECTS .
        }
        FILTER NOT EXISTS {
            ?m heo:partOfModuleAccount ?rootParent .
        }
    }
  `;

  return queryHeo(query);
}

export function getModuleAccountsForParent(parentIri: string) {
  const query = `
    ${HEO_PREFIX}

    SELECT
        ?moduleAccountName ?contributeModuleAccountECTS ?m
    WHERE {
        ${parentIri} a heo:ModuleAccount .

        ?m a heo:ModuleAccount ;
            heo:partOfModuleAccount ${parentIri} ;
            heo:moduleAccountName ?moduleAccountName .
        OPTIONAL {
            ?m heo:contributeModuleAccountECTS ?contributeModuleAccountECTS .
        }
    }
  `;

  return queryHeo(query);
}

export function getModulesForModuleAccount(moduleAccountIri: string) {
  const query = `
    ${HEO_PREFIX}

    SELECT DISTINCT
        ?module
        ?moduleName
        ?moduleDescription
        ?offeringFrequency
        ?recommendedStudyTerm
        ?moduleDuration
    WHERE {
        ${moduleAccountIri} a heo:ModuleAccount .
        ?y a heo:ModuleInRegulation ;
            heo:isInModuleAccount ${moduleAccountIri} ;
            heo:basedOnModule ?module .
        ?module a heo:Module ;
            heo:moduleName ?moduleName .
        OPTIONAL {
            ?module heo:moduleDescription ?moduleDescription .
            FILTER (
                LANG(?moduleDescription) = "de" ||
                LANG(?moduleDescription) = "de-DE" ||
                LANG(?moduleDescription) = ""
            )
        }
        OPTIONAL {
            ?module heo:offeringFrequency ?offeringFrequency .
            FILTER (
                LANG(?offeringFrequency) = "de" ||
                LANG(?offeringFrequency) = "de-DE" ||
                LANG(?offeringFrequency) = ""
            )
        }
        OPTIONAL {
            ?module heo:recommendedStudyTerm ?recommendedStudyTerm .
        }
        OPTIONAL {
            ?module heo:moduleDuration ?moduleDuration .
        }
        FILTER (
            LANG(?moduleName) = "de" ||
            LANG(?moduleName) = "de-DE"
        )
    }
  `;

  return queryHeo(query);
}

export function getModuleAccountsForModule(moduleIri: string) {
  const query = `
    ${HEO_PREFIX}

    SELECT DISTINCT ?moduleAccount ?moduleAccountName
    WHERE {
        ?moduleInRegulation a heo:ModuleInRegulation ;
            heo:isInModuleAccount ?moduleAccount ;
            heo:basedOnModule ${moduleIri} .
        ?moduleAccount a heo:ModuleAccount ;
            heo:moduleAccountName ?moduleAccountName .
    }
  `;

  return queryHeo(query);
}

export function getCoordinatorForModule(moduleIri: string) {
  const query = `
    ${HEO_PREFIX}

    SELECT DISTINCT ?coordinator ?firstName ?lastName ?title
    WHERE {
        ${moduleIri} heo:coordinatedBy ?coordinator .
        ?coordinator
            (heo:firstName|heo:hasFirstName) ?firstName ;
            (heo:lastName|heo:hasLastName) ?lastName ;
            (heo:academicTitle|heo:hasAcademicTitle) ?title .
    }
  `;

  return queryHeo(query);
}
