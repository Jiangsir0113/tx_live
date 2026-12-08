import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import { Form } from '@rjsf/mui';
import { englishStringTranslator } from '@rjsf/utils';
import type { RJSFSchema } from '@rjsf/utils';
import validator from '@rjsf/validator-ajv8';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { isRecord } from './webui';
import type { Configuration, ExtensionDetails } from './webui';

type Props = {
  extension: ExtensionDetails;
  disabled: boolean;
  apply: (config: Configuration) => Promise<void>;
  toggle: () => Promise<void>;
};

function translateSchema(
  schema: RJSFSchema,
  translate: (key: string, fallback: string) => string
): RJSFSchema {
  const properties = Object.fromEntries(
    Object.entries(schema.properties ?? {}).map(([name, definition]) => {
      if (typeof definition === 'boolean') {
        return [name, definition];
      }

      return [
        name,
        {
          ...translateSchema(definition, translate),
          title: translate(name, definition.title ?? name),
          description: translate(
            `${name}_description`,
            definition.description ?? ''
          ),
        },
      ];
    })
  );
  const additionalProperties = schema.additionalProperties;
  const items = schema.items;
  return {
    ...schema,
    ...(schema.properties && { properties }),
    ...(typeof additionalProperties === 'object' && {
      additionalProperties: translateSchema(additionalProperties, translate),
    }),
    ...(Array.isArray(items)
      ? {
          items: items.map((item) =>
            typeof item === 'object' ? translateSchema(item, translate) : item
          ),
        }
      : typeof items === 'object' && {
          items: translateSchema(items, translate),
        }),
  };
}

const ExtensionEditor = ({ extension, disabled, apply, toggle }: Props) => {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      extension.schema &&
      translateSchema(extension.schema, (key, defaultValue) =>
        t(`serverManagement.fields.${key}`, { defaultValue })
      ),
    [extension.schema, t]
  );
  const [data, setData] = useState(extension.config);
  const [mode, setMode] = useState<'form' | 'json'>(schema ? 'form' : 'json');
  const [json, setJson] = useState(() =>
    JSON.stringify(extension.config, null, 2)
  );
  const [invalid, setInvalid] = useState(false);

  const parseConfiguration = () => {
    try {
      const value: unknown = JSON.parse(json);
      if (isRecord(value)) {
        setInvalid(false);
        return value;
      }
    } catch {
      // Display one localized message for invalid JSON and non-object input.
    }

    setInvalid(true);
    return undefined;
  };

  const changeMode = (next: unknown) => {
    if (next === 'json') {
      setJson(JSON.stringify(data, null, 2));
      setMode(next);
    } else if (next === 'form') {
      const configuration = parseConfiguration();
      if (configuration) {
        setData(configuration);
        setMode(next);
      }
    }
  };

  const applyJson = () => {
    const configuration = parseConfiguration();
    if (configuration) {
      void apply(configuration);
    }
  };

  const applyLabel = t(
    extension.loaded
      ? 'serverManagement.apply'
      : 'serverManagement.applyAndEnable'
  );
  return (
    <Stack spacing={2}>
      <Stack
        direction='row'
        spacing={1}
        alignItems='center'
        justifyContent='space-between'
      >
        <Typography variant='h6'>
          {t(`serverManagement.extensions.${extension.name}`, {
            defaultValue: extension.name,
          })}
        </Typography>
        <Button onClick={() => void toggle()} disabled={disabled}>
          {t(
            extension.loaded
              ? 'serverManagement.disable'
              : 'serverManagement.enable'
          )}
        </Button>
      </Stack>
      {extension.description && (
        <Typography color='text.secondary'>{extension.description}</Typography>
      )}
      {schema && (
        <ToggleButtonGroup
          size='small'
          value={mode}
          exclusive
          onChange={(_event, next) => changeMode(next)}
        >
          <ToggleButton value='form'>{t('serverManagement.form')}</ToggleButton>
          <ToggleButton value='json'>{t('serverManagement.json')}</ToggleButton>
        </ToggleButtonGroup>
      )}
      {mode === 'form' && schema ? (
        <Form
          disabled={disabled}
          formData={data}
          schema={schema}
          validator={validator}
          translateString={(text, parameters) =>
            t(`serverManagement.formStrings.${text}`, {
              defaultValue: englishStringTranslator(text, parameters),
            })
          }
          onChange={({ formData }) => isRecord(formData) && setData(formData)}
          onSubmit={({ formData }) =>
            isRecord(formData) && void apply(formData)
          }
        >
          <Button
            disabled={disabled}
            type='submit'
            variant='contained'
            sx={{ mt: 2 }}
          >
            {applyLabel}
          </Button>
        </Form>
      ) : (
        <>
          <TextField
            label={t('serverManagement.json')}
            multiline
            minRows={12}
            fullWidth
            value={json}
            error={invalid}
            slotProps={{ input: { sx: { fontFamily: 'monospace' } } }}
            onChange={(event) => {
              setJson(event.target.value);
              setInvalid(false);
            }}
          />
          {invalid && (
            <Alert severity='error'>{t('serverManagement.invalidJson')}</Alert>
          )}
          <Button
            disabled={disabled}
            onClick={applyJson}
            variant='contained'
            sx={{ alignSelf: 'start' }}
          >
            {applyLabel}
          </Button>
        </>
      )}
    </Stack>
  );
};

export default ExtensionEditor;
