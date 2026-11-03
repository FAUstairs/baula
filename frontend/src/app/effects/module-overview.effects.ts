import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { RestService } from '../rest.service';
import { catchError, map, mergeMap, switchMap } from 'rxjs/operators';
import { of } from 'rxjs';
import {
  ModuleHandbookActions,
  UnknownModulesActions,
} from '../actions/module-overview.actions';

@Injectable()
export class ModuleOverviewEffects {
  private actions$ = inject(Actions);
  private rest = inject(RestService);

  loadModules$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ModuleHandbookActions.loadModuleHandbook),
      switchMap((props) =>
        this.rest.getModulhandbookStructure(props.id, props.version).pipe(
          map((mhb) =>
            ModuleHandbookActions.loadModuleHandbookSuccess({ mhb }),
          ),
          catchError((error) =>
            of(ModuleHandbookActions.loadModuleHandbookFailure({ error })),
          ),
        ),
      ),
    ),
  );

  loadModulesForStudyProgramme$ = createEffect(() =>
    this.actions$.pipe(
      ofType(ModuleHandbookActions.loadModuleHandbookByStudyProgramme),
      switchMap(({ studyProgrammeIri }) =>
        this.rest.getModulehandbookForStudyProgramme(studyProgrammeIri).pipe(
          map((mhb) =>
            ModuleHandbookActions.loadModuleHandbookSuccess({ mhb }),
          ),
          catchError((error) =>
            of(ModuleHandbookActions.loadModuleHandbookFailure({ error })),
          ),
        ),
      ),
    ),
  );

  loadUnknownModule$ = createEffect(() =>
    this.actions$.pipe(
      ofType(UnknownModulesActions.loadUnknownModule),
      mergeMap((props) =>
        this.rest
          .getModuleByAcronymAndVersion(props.acronym, props.version)
          .pipe(
            map((module) =>
              UnknownModulesActions.loadUnknownModuleSuccess({ module }),
            ),
            catchError((error) =>
              of(UnknownModulesActions.loadUnknownModuleFailure({ error })),
            ),
          ),
      ),
    ),
  );
}
