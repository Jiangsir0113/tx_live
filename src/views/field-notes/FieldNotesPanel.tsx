/**
 * @file Component for editing and exporting Markdown notes.
 */

import Save from '@mui/icons-material/Save';
import IconButton from '@mui/material/IconButton';
import formatDate from 'date-fns/format';
import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { connect } from 'react-redux';

import { makeStyles } from '@skybrush/app-theme-mui';

import { TooltipWithContainerFromContext as Tooltip } from '~/containerContext';
import { updateFieldNotes } from '~/features/field-notes/slice';
import type { RootState } from '~/store/reducers';
import { writeTextToFile } from '~/utils/filesystem';

const useStyles = makeStyles((theme) => ({
  editorWrapper: {
    height: '100%',
    position: 'relative',
  },
  editor: {
    backgroundColor: theme.palette.background.paper,
    border: 0,
    boxSizing: 'border-box',
    color: theme.palette.text.primary,
    display: 'block',
    font: 'inherit',
    height: '100%',
    padding: theme.spacing(1, 6, 1, 1),
    resize: 'none',
    width: '100%',
    '&:focus-visible': {
      outlineOffset: -2,
    },
  },
  saveIcon: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
}));

type Props = {
  contents: string;
  updateFieldNotes: (value: string) => void;
};

const FieldNotesPanel = ({ contents, updateFieldNotes }: Props) => {
  const { t } = useTranslation();
  const classes = useStyles();
  const notes = typeof contents === 'string' ? contents : '';

  const exportNotes = () => {
    void writeTextToFile(
      notes,
      `notes_${formatDate(new Date(), 'yyyy-MM-dd_HH-mm-ss')}.md`,
      { title: t('localizedWorkflow.exportNotes') }
    );
  };

  const handleFormattingShortcut = (
    event: KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if (
      event.nativeEvent.isComposing ||
      !(event.ctrlKey || event.metaKey) ||
      event.altKey ||
      event.shiftKey
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    const marker = key === 'b' ? '**' : key === 'i' ? '_' : undefined;
    if (!marker) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    const input = event.currentTarget;
    const { value, selectionStart, selectionEnd } = input;
    const selected = value.slice(selectionStart, selectionEnd);
    const start = selectionStart - marker.length;
    if (
      start >= 0 &&
      value.startsWith(marker, start) &&
      value.startsWith(marker, selectionEnd)
    ) {
      input.setRangeText(
        selected,
        start,
        selectionEnd + marker.length,
        'select'
      );
    } else {
      input.setRangeText(
        `${marker}${selected}${marker}`,
        selectionStart,
        selectionEnd
      );
      input.setSelectionRange(
        selectionStart + marker.length,
        selectionEnd + marker.length
      );
    }

    updateFieldNotes(input.value);
  };

  return (
    <div className={classes.editorWrapper}>
      <textarea
        aria-label={t('view.field-notes')}
        className={classes.editor}
        value={notes}
        onChange={(event) => updateFieldNotes(event.currentTarget.value)}
        onKeyDown={handleFormattingShortcut}
      />
      <Tooltip
        content={t('fieldNotesPanel.exportNotesAsFile')}
        placement='left'
      >
        <IconButton
          aria-label={t('fieldNotesPanel.exportNotesAsFile')}
          className={classes.saveIcon}
          size='large'
          onClick={exportNotes}
        >
          <Save />
        </IconButton>
      </Tooltip>
    </div>
  );
};

export default connect(
  // mapStateToProps
  (state: RootState) => ({
    contents: state.fieldNotes.contents,
  }),
  // mapDispatchToProps
  {
    updateFieldNotes,
  }
)(FieldNotesPanel);
