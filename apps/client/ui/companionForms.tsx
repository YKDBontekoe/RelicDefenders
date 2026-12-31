import { useState } from 'preact/hooks';
import { Check, Crosshair, Heart, LockKeyhole, Sparkles } from 'lucide-preact';
import { companionOf, FormId, formRoles, formStage, petForms } from '../../../packages/content';
import type { Pet } from '../../../packages/progression';
import { act, working } from '../store';
import { Button, Head } from './common';

/** Position of the Forms tab in a companion's training. */
export const formTab = 1;
/** Track the open training tab and the form shown on the stage. */
export function useFormStudy(pet?: Pet) {
  const [open, setOpen] = useState<number>();
  const [look, setLook] = useState<FormId>();
  // Open the forms for a grown companion that still has to choose.
  const undecided = !!pet && pet.stage >= formStage && pet.form === undefined;
  const tab = open ?? (undecided ? formTab : 0);
  const shown = look ?? pet?.form ?? FormId.Partner;
  const study = {
    tab,
    shown,
    change(next: number) {
      setOpen(next);
      setLook(undefined);
    },
    /** Preview a form and stay on this tab, also after the choice is saved. */
    show(form: FormId) {
      setOpen(formTab);
      setLook(form);
    },
    reset() {
      setOpen(undefined);
      setLook(undefined);
    },
  };
  return { study, form: tab === formTab ? shown : pet?.form };
}
export type FormStudy = ReturnType<typeof useFormStudy>['study'];

const formIds = [FormId.Partner, FormId.Ranger] as const;
/** Compare both forms. Selecting one only shows it on the stage until it is confirmed. */
export function PetForms({ pet, study }: { pet: Pet; study: FormStudy }) {
  const { shown, show } = study;
  const grown = pet.stage >= formStage,
    choice = petForms[pet.kind][shown];
  return (
    <>
      <Head extra={<small>{grown ? 'Free to change' : 'From Mature'}</small>}>Evolution</Head>
      <small>
        {grown
          ? 'Pick how this companion fights. You can change it between battles.'
          : 'Raise this companion to Mature to pick one of these forms. Select one to see it.'}
      </small>
      {formIds.map((form) => {
        const { name, text } = petForms[pet.kind][form],
          spec = companionOf(pet.kind, form);
        return (
          <button
            type="button"
            class="buildItem petForm"
            aria-pressed={shown === form}
            onClick={() => show(form)}
          >
            {form === FormId.Partner ? <Heart /> : <Crosshair />}
            <div class="grow">
              <b>
                {name}
                {pet.form === form && <Check aria-label="Current form" />}
              </b>
              <small class="aqua">{formRoles[form]}</small>
              <small>{text}</small>
              <small class="muted">
                Command: {spec.ability} · {spec.cooldown}s
              </small>
            </div>
          </button>
        );
      })}
      <Button
        accent="gold"
        disabled={working.value || !grown || pet.form === shown}
        onClick={() => {
          show(shown);
          void act({ type: 'petForm', pet: pet.id, form: shown }, 'Companion evolved into ' + choice.name);
        }}
      >
        {!grown ? <LockKeyhole /> : pet.form === shown ? <Check /> : <Sparkles />}
        {pet.form === shown
          ? 'Current form'
          : (pet.form === undefined ? 'Evolve into ' : 'Change to ') + choice.name}
      </Button>
    </>
  );
}
